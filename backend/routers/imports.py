from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from database import get_db
from models import Deck, DeckCard, OwnedCard
from schemas import HEX_COLOR, OwnedCardCreate
from services.deck_lists import check_color_free, free_color, prune_orphan_listings
from services.importer import parse_list, resolve
from services.scryfall import flatten_card

router = APIRouter(prefix="/import", tags=["import"])

# Sections whose cards are not part of the deck itself
SKIPPED_SECTIONS = {"sideboard", "maybeboard", "maybe", "considering"}


class ImportRequest(BaseModel):
    text: str
    deck_name: str
    dry_run: bool = True
    color: str | None = Field(default=None, pattern=HEX_COLOR)  # used when the deck is new
    # Answers for cards already owned outside this deck (oracle_ids). Every such
    # card must be in exactly one list before the import is saved.
    new_copy_oracle_ids: list[str] = []      # bought another copy: add it, stored in the deck
    # Same physical copy: oracle_id -> scryfall_id of the owned printing to share.
    # That printing is only put on the deck's list; no copy is added.
    shared_copies: dict[str, str] = {}


@router.post("/deck")
async def import_deck(req: ImportRequest, db: Session = Depends(get_db)):
    """
    Import a pasted list into a deck.

    dry_run=True (default) resolves every line against Scryfall and returns a
    preview without saving. dry_run=False replaces the deck's contents with the list.
    """
    deck_name = req.deck_name.strip()
    if not deck_name:
        raise HTTPException(status_code=422, detail="Deck name is required")
    location_name = f"Deck: {deck_name}"

    parsed = parse_list(req.text)
    included = [l for l in parsed.lines if l.section not in SKIPPED_SECTIONS]
    skipped = [l for l in parsed.lines if l.section in SKIPPED_SECTIONS]
    if not included:
        raise HTTPException(status_code=422, detail="No card lines found in the list")

    await resolve(included)

    existing = db.query(OwnedCard).filter(OwnedCard.location_name == location_name).all()
    deck_exists = db.query(Deck).filter(Deck.name == deck_name).first() is not None

    lines_out = []
    for l in included:
        c = l.card
        lines_out.append(
            {
                "line_no": l.line_no,
                "raw": l.raw,
                "qty": l.qty,
                "foil": l.foil,
                "status": l.status,
                "message": l.message,
                "match": None
                if not c
                else {
                    "name": c.get("name"),
                    "set": c.get("set", "").upper(),
                    "set_name": c.get("set_name"),
                    "collector_number": c.get("collector_number"),
                    "image": flatten_card(c)["image_uri_small"],
                },
            }
        )

    resolved = [l for l in included if l.card]

    # Cards in the list already owned somewhere other than this deck
    # (copies in this deck are replaced by the import, so they don't count)
    list_qty: dict[str, int] = {}
    list_name: dict[str, str] = {}
    list_image: dict[str, str | None] = {}
    for l in resolved:
        oid = l.card.get("oracle_id")
        if oid:
            list_qty[oid] = list_qty.get(oid, 0) + l.qty
            list_name.setdefault(oid, l.card.get("name"))
            list_image.setdefault(oid, flatten_card(l.card)["image_uri_small"])
    list_printings: dict[str, set[str]] = {}
    for l in resolved:
        if l.card.get("oracle_id"):
            list_printings.setdefault(l.card["oracle_id"], set()).add(l.card["id"])

    # oracle_id -> {scryfall_id: printing info with where its copies are}
    elsewhere: dict[str, dict[str, dict]] = {}
    if list_qty:
        rows = (
            db.query(OwnedCard)
            .filter(OwnedCard.oracle_id.in_(list_qty.keys()), OwnedCard.location_name != location_name)
            .order_by(OwnedCard.location_name)
            .all()
        )
        for c in rows:
            p = elsewhere.setdefault(c.oracle_id, {}).setdefault(
                c.scryfall_id,
                {
                    "scryfall_id": c.scryfall_id,
                    "set": (c.set_code or "").upper(),
                    "set_name": c.set_name,
                    "collector_number": c.collector_number,
                    "image": c.image_uri_small,
                    "same_as_list": c.scryfall_id in list_printings.get(c.oracle_id, set()),
                    "locations": [],
                },
            )
            hit = next((x for x in p["locations"] if x["location_name"] == c.location_name), None)
            if hit:
                hit["quantity"] += c.quantity or 1
            else:
                p["locations"].append({"location_name": c.location_name, "quantity": c.quantity or 1})
    already_owned = [
        {
            "oracle_id": oid,
            "name": list_name[oid],
            "image": list_image[oid],
            "qty_in_list": list_qty[oid],
            # The printing the list asks for first, then other arts you own
            "owned_printings": sorted(printings.values(), key=lambda p: (not p["same_as_list"], p["set"], p["collector_number"] or "")),
        }
        for oid, printings in sorted(elsewhere.items(), key=lambda kv: list_name[kv[0]] or "")
    ]

    summary = {
        "deck_name": deck_name,
        "deck_exists": deck_exists,
        "existing_entries": len(existing),
        "existing_cards": sum(c.quantity or 0 for c in existing),
        "total_cards": sum(l.qty for l in resolved),
        "ok": sum(1 for l in included if l.status == "ok"),
        "fallback": sum(1 for l in included if l.status == "fallback"),
        "not_found": sum(1 for l in included if l.status == "not_found"),
        "skipped_sideboard": sum(l.qty for l in skipped),
        "unreadable": parsed.errors,
        "lines": lines_out,
        "already_owned": already_owned,
        "imported": False,
    }
    if req.dry_run:
        return summary

    # --- Every already-owned card needs an answer: new copy or shared copy ---
    new_ids, shared = set(req.new_copy_oracle_ids), dict(req.shared_copies)
    if new_ids & shared.keys():
        both = sorted(list_name.get(o) or o for o in new_ids & shared.keys())
        raise HTTPException(status_code=422, detail=f"Marked both new and shared: {', '.join(both)}")
    unanswered = [c["name"] for c in already_owned if c["oracle_id"] not in new_ids | shared.keys()]
    if unanswered:
        raise HTTPException(
            status_code=422,
            detail=f"Choose new copy or shared copy for: {', '.join(unanswered)}",
        )
    for oid, sid in shared.items():
        if sid not in elsewhere.get(oid, {}):  # can only share a copy that exists outside this deck
            raise HTTPException(status_code=422, detail=f"No owned copy to share for {list_name.get(oid) or oid}")

    # --- Commit: replace the deck's contents with the resolved list ---
    deck = db.query(Deck).filter(Deck.name == deck_name).first()
    if deck is None:
        if req.color:
            check_color_free(db, req.color)
        color = (req.color or free_color(db)).lower()
        deck = Deck(name=deck_name, color=color)
        db.add(deck)
        db.flush()
    for row in existing:
        db.delete(row)
    # The imported list becomes the deck's list
    db.query(DeckCard).filter(DeckCard.deck_id == deck.id).delete()
    listed: dict[str, DeckCard] = {}
    for l in resolved:
        oid = l.card.get("oracle_id")
        # A shared card lists the owned printing chosen; otherwise the list's printing
        sid = shared.get(oid) or l.card["id"]
        if sid in listed:
            listed[sid].quantity += l.qty
        else:
            listed[sid] = DeckCard(deck_id=deck.id, scryfall_id=sid, oracle_id=oid, name=l.card.get("name"), quantity=l.qty)
    db.add_all(listed.values())

    merged: dict[tuple[str, bool], OwnedCardCreate] = {}
    for l in resolved:
        if l.card.get("oracle_id") in shared:
            continue  # shared: the existing copy serves this deck too, it's only listed
        key = (l.card["id"], l.foil)
        if key in merged:
            merged[key].quantity += l.qty
            continue
        merged[key] = OwnedCardCreate(
            **flatten_card(l.card),
            foil=l.foil,
            condition="NM",
            quantity=l.qty,
            location_type="deck",
            location_name=location_name,
            notes="Etched" if l.etched else None,
        )
    for card in merged.values():
        db.add(OwnedCard(**card.model_dump()))
    db.flush()
    # Replaced copies may have been the last of their printing that other decks shared
    prune_orphan_listings(db, [row.scryfall_id for row in existing])
    db.commit()

    summary["imported"] = True
    summary["entries_created"] = len(merged)
    summary["copies_added"] = sum(c.quantity for c in merged.values())
    summary["shared_cards"] = len(shared)
    return summary
