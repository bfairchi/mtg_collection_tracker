from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from database import get_db
from models import Deck, OwnedCard
from schemas import OwnedCardCreate
from services.importer import parse_list, resolve
from services.scryfall import flatten_card

router = APIRouter(prefix="/import", tags=["import"])

# Sections whose cards are not part of the deck itself
SKIPPED_SECTIONS = {"sideboard", "maybeboard", "maybe", "considering"}


class ImportRequest(BaseModel):
    text: str
    deck_name: str
    dry_run: bool = True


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
        "imported": False,
    }
    if req.dry_run:
        return summary

    # --- Commit: replace the deck's contents with the resolved list ---
    if not deck_exists:
        db.add(Deck(name=deck_name))
    for row in existing:
        db.delete(row)

    merged: dict[tuple[str, bool], OwnedCardCreate] = {}
    for l in resolved:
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
    db.commit()

    summary["imported"] = True
    summary["entries_created"] = len(merged)
    return summary
