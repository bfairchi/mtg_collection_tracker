from fastapi import HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from models import Deck, DeckCard, OwnedCard

DECK_PREFIX = "Deck: "


def deck_for_location(db: Session, location_name: str | None) -> Deck | None:
    """The deck a location name like "Deck: Mono Red" points at, if any."""
    if not location_name or not location_name.startswith(DECK_PREFIX):
        return None
    return db.query(Deck).filter(Deck.name == location_name[len(DECK_PREFIX):]).first()


def color_owner(db: Session, color: str, exclude_deck_id: int | None = None) -> Deck | None:
    """The deck already using this color (case-insensitive), other than exclude_deck_id."""
    q = db.query(Deck).filter(func.lower(Deck.color) == color.lower())
    if exclude_deck_id is not None:
        q = q.filter(Deck.id != exclude_deck_id)
    return q.first()


def check_color_free(db: Session, color: str, exclude_deck_id: int | None = None) -> None:
    owner = color_owner(db, color, exclude_deck_id)
    if owner:
        raise HTTPException(status_code=409, detail=f'That color is already used by "{owner.name}"')


def free_color(db: Session) -> str:
    """A color no deck uses yet."""
    from migrations import pick_free_color

    return pick_free_color({(c or "").lower() for (c,) in db.query(Deck.color)})


def deck_card_counts(db: Session) -> dict[int, tuple[int, int]]:
    """
    {deck_id: (stored, total)}, counting quantity (4 Swamps of one art = 4).
    stored: copies kept in the deck itself.
    total: every card associated with the deck. Per printing, the copies stored
    in it or the quantity on its list, whichever is higher, so shared copies
    stored in another deck count here too.
    """
    decks = {f"{DECK_PREFIX}{name}": deck_id for deck_id, name in db.query(Deck.id, Deck.name)}
    stored_by_printing: dict[tuple[int, str], int] = {}
    rows = (
        db.query(OwnedCard.location_name, OwnedCard.scryfall_id, func.sum(func.coalesce(OwnedCard.quantity, 1)))
        .filter(OwnedCard.location_name.in_(decks.keys()))
        .group_by(OwnedCard.location_name, OwnedCard.scryfall_id)
    )
    for loc, sid, qty in rows:
        stored_by_printing[(decks[loc], sid)] = int(qty or 0)
    total_by_printing = dict(stored_by_printing)
    for deck_id, sid, qty in db.query(DeckCard.deck_id, DeckCard.scryfall_id, DeckCard.quantity):
        key = (deck_id, sid)
        total_by_printing[key] = max(total_by_printing.get(key, 0), qty or 1)
    counts: dict[int, tuple[int, int]] = {}
    for (deck_id, sid), total in total_by_printing.items():
        stored, prev_total = counts.get(deck_id, (0, 0))
        counts[deck_id] = (stored + stored_by_printing.get((deck_id, sid), 0), prev_total + total)
    return counts


def deck_links(db: Session) -> list[dict]:
    """
    Cards a deck uses but doesn't hold: a printing on deck A's list with fewer
    copies stored in A than listed, while another deck B stores a copy.
    One row per (A, B, printing): {deck_id: A, holder_deck_id: B, scryfall_id, name}.
    """
    decks = {f"{DECK_PREFIX}{name}": deck_id for deck_id, name in db.query(Deck.id, Deck.name)}
    stored: dict[tuple[int, str], int] = {}
    holders: dict[str, list[int]] = {}
    names: dict[str, str] = {}
    rows = (
        db.query(
            OwnedCard.location_name,
            OwnedCard.scryfall_id,
            func.sum(func.coalesce(OwnedCard.quantity, 1)),
            func.min(OwnedCard.name),
        )
        .filter(OwnedCard.location_name.in_(decks.keys()))
        .group_by(OwnedCard.location_name, OwnedCard.scryfall_id)
    )
    for loc, sid, qty, name in rows:
        stored[(decks[loc], sid)] = int(qty or 0)
        holders.setdefault(sid, []).append(decks[loc])
        names[sid] = name
    links = []
    for deck_id, sid, qty, name in db.query(DeckCard.deck_id, DeckCard.scryfall_id, DeckCard.quantity, DeckCard.name):
        if (qty or 1) <= stored.get((deck_id, sid), 0):
            continue  # the deck holds its own copies
        for holder in holders.get(sid, []):
            if holder != deck_id:
                links.append({"deck_id": deck_id, "holder_deck_id": holder, "scryfall_id": sid, "name": name or names.get(sid)})
    return sorted(links, key=lambda l: (l["deck_id"], l["holder_deck_id"], l["name"] or ""))


def ensure_listed(
    db: Session, deck: Deck, scryfall_id: str | None, oracle_id: str | None, name: str | None, quantity: int = 1
) -> None:
    """Put a printing on a deck's list if it isn't there yet (does not commit)."""
    if not scryfall_id:
        return
    exists = db.query(DeckCard).filter(DeckCard.deck_id == deck.id, DeckCard.scryfall_id == scryfall_id).first()
    if not exists:
        db.add(DeckCard(deck_id=deck.id, scryfall_id=scryfall_id, oracle_id=oracle_id, name=name, quantity=quantity))
