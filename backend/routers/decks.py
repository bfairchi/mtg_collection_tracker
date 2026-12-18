from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from database import get_db
from models import Deck, DeckCard, OwnedCard
from schemas import DeckCreate, DeckOut, DeckUpdate, OwnedCardOut
from services.deck_lists import (
    DECK_PREFIX,
    UNSORTED,
    check_color_free,
    deck_card_counts,
    deck_links,
    ensure_listed,
    ensure_unsorted,
)

router = APIRouter(prefix="/decks", tags=["decks"])


def _get_deck(db: Session, deck_id: int) -> Deck:
    deck = db.query(Deck).filter(Deck.id == deck_id).first()
    if not deck:
        raise HTTPException(status_code=404, detail="Deck not found")
    return deck


@router.get("/", response_model=list[DeckOut])
def list_decks(db: Session = Depends(get_db)):
    counts = deck_card_counts(db)
    return [_out(d, counts) for d in db.query(Deck).order_by(Deck.name).all()]


def _out(deck: Deck, counts: dict[int, tuple[int, int]]) -> DeckOut:
    stored, total = counts.get(deck.id, (0, 0))
    return DeckOut.model_validate(deck).model_copy(update={"card_count": stored, "total_count": total})


@router.post("/", response_model=DeckOut, status_code=201)
def create_deck(deck: DeckCreate, db: Session = Depends(get_db)):
    deck.name = deck.name.strip()
    if not deck.name:
        raise HTTPException(status_code=422, detail="Deck name is required")
    existing = db.query(Deck).filter(Deck.name == deck.name).first()
    if existing:
        return existing  # idempotent: return existing deck if name matches
    check_color_free(db, deck.color)
    deck.color = deck.color.lower()
    db_deck = Deck(**deck.model_dump())
    db.add(db_deck)
    db.commit()
    db.refresh(db_deck)
    return db_deck


@router.patch("/{deck_id}", response_model=DeckOut)
def update_deck(deck_id: int, update: DeckUpdate, db: Session = Depends(get_db)):
    deck = _get_deck(db, deck_id)
    changes = update.model_dump(exclude_unset=True)
    new_name = (changes.pop("name", None) or "").strip()
    if new_name and new_name != deck.name:
        if db.query(Deck).filter(Deck.name == new_name).first():
            raise HTTPException(status_code=409, detail=f'A deck named "{new_name}" already exists')
        # Cards stored in the deck follow the rename
        db.query(OwnedCard).filter(OwnedCard.location_name == f"{DECK_PREFIX}{deck.name}").update(
            {OwnedCard.location_name: f"{DECK_PREFIX}{new_name}"}, synchronize_session=False
        )
        deck.name = new_name
    if "commander_scryfall_id" in changes:
        sid = changes.pop("commander_scryfall_id")
        if sid is None:
            deck.commander_scryfall_id = deck.commander_name = deck.commander_image = None
        else:
            card = db.query(OwnedCard).filter(OwnedCard.scryfall_id == sid).first()
            if not card:
                raise HTTPException(status_code=404, detail="You don't own that card")
            deck.commander_scryfall_id = sid
            deck.commander_name = card.name
            deck.commander_image = card.image_uri_art_crop or card.image_uri_normal
    if changes.get("color"):
        check_color_free(db, changes["color"], exclude_deck_id=deck.id)
        changes["color"] = changes["color"].lower()
    for field, value in changes.items():
        if field == "color" and value is None:
            continue  # a deck always keeps a color
        setattr(deck, field, value)
    db.commit()
    db.refresh(deck)
    return _out(deck, deck_card_counts(db))


@router.get("/links")
def links_between_decks(db: Session = Depends(get_db)):
    """Cards each deck uses that are stored in another deck (see deck_links)."""
    return deck_links(db)


@router.get("/memberships")
def deck_memberships(db: Session = Depends(get_db)):
    """
    For every printing on at least one deck list:
    {scryfall_id: {"deck_ids": [...], "owned": copies of that printing owned anywhere}}.
    """
    out: dict[str, dict] = {}
    for deck_id, scryfall_id in db.query(DeckCard.deck_id, DeckCard.scryfall_id).all():
        out.setdefault(scryfall_id, {"deck_ids": [], "owned": 0})["deck_ids"].append(deck_id)
    if out:
        owned = (
            db.query(OwnedCard.scryfall_id, func.sum(func.coalesce(OwnedCard.quantity, 1)))
            .filter(OwnedCard.scryfall_id.in_(out.keys()))
            .group_by(OwnedCard.scryfall_id)
            .all()
        )
        for scryfall_id, total in owned:
            out[scryfall_id]["owned"] = int(total or 0)
    return out


@router.get("/{deck_name}/cards", response_model=list[OwnedCardOut])
def cards_in_deck(deck_name: str, db: Session = Depends(get_db)):
    """
    Owned copies stored in the deck, plus copies kept elsewhere of printings on
    its list that the deck doesn't hold enough of itself (shared or missing).
    """
    location_name = f"{DECK_PREFIX}{deck_name}"
    stored = db.query(OwnedCard).filter(OwnedCard.location_name == location_name).order_by(OwnedCard.name).all()
    deck = db.query(Deck).filter(Deck.name == deck_name).first()
    if not deck:
        return stored
    held: dict[str, int] = {}
    for c in stored:
        held[c.scryfall_id] = held.get(c.scryfall_id, 0) + (c.quantity or 1)
    short = [
        sid
        for sid, listed in db.query(DeckCard.scryfall_id, DeckCard.quantity).filter(DeckCard.deck_id == deck.id)
        if held.get(sid, 0) < (listed or 1)
    ]
    elsewhere = (
        db.query(OwnedCard)
        .filter(OwnedCard.scryfall_id.in_(short), OwnedCard.location_name != location_name)
        .all()
        if short
        else []
    )
    return sorted(stored + elsewhere, key=lambda c: c.name or "")


class ListCardRequest(BaseModel):
    scryfall_id: str
    oracle_id: str | None = None
    name: str | None = None


@router.post("/{deck_id}/cards", status_code=204)
def add_to_list(deck_id: int, req: ListCardRequest, db: Session = Depends(get_db)):
    """Put a printing on a deck's list without moving any copy."""
    deck = _get_deck(db, deck_id)
    ensure_listed(db, deck, req.scryfall_id, req.oracle_id, req.name)
    db.commit()


@router.delete("/{deck_id}/cards/{scryfall_id}", status_code=204)
def remove_from_list(deck_id: int, scryfall_id: str, db: Session = Depends(get_db)):
    """Take a printing off a deck's list. Copies stored in the deck stay there."""
    _get_deck(db, deck_id)
    db.query(DeckCard).filter(DeckCard.deck_id == deck_id, DeckCard.scryfall_id == scryfall_id).delete()
    db.commit()


@router.post("/{deck_id}/remove-card/{card_id}")
def remove_card_from_deck(deck_id: int, card_id: int, db: Session = Depends(get_db)):
    """
    Take an owned card out of a deck without deleting it.
    A copy stored in the deck goes back into the collection (Unsorted storage).
    The printing comes off the deck's list unless the deck still stores other
    copies of it. A shared copy stored elsewhere just comes off the list.
    Returns {"moved_to": "Unsorted" | null}.
    """
    from routers.cards import MoveRequest, move_card

    deck = _get_deck(db, deck_id)
    card = db.query(OwnedCard).filter(OwnedCard.id == card_id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    location_name = f"{DECK_PREFIX}{deck.name}"
    sid = card.scryfall_id
    moved_to = None
    if card.location_name == location_name:
        ensure_unsorted(db)
        db.commit()
        move_card(card.id, MoveRequest(location_type="storage", location_name=UNSORTED), db)
        moved_to = UNSORTED
    still_stored = (
        db.query(OwnedCard.id)
        .filter(OwnedCard.location_name == location_name, OwnedCard.scryfall_id == sid)
        .first()
    )
    if not still_stored:
        db.query(DeckCard).filter(DeckCard.deck_id == deck.id, DeckCard.scryfall_id == sid).delete()
    if deck.commander_scryfall_id == sid and not still_stored:
        deck.commander_scryfall_id = deck.commander_name = deck.commander_image = None
    db.commit()
    return {"moved_to": moved_to}


@router.delete("/{deck_id}", status_code=204)
def delete_deck(deck_id: int, db: Session = Depends(get_db)):
    deck = _get_deck(db, deck_id)
    db.query(DeckCard).filter(DeckCard.deck_id == deck_id).delete()
    db.delete(deck)
    db.commit()
