from sqlalchemy.orm import Session

from models import Deck, DeckCard

DECK_PREFIX = "Deck: "


def deck_for_location(db: Session, location_name: str | None) -> Deck | None:
    """The deck a location name like "Deck: Mono Red" points at, if any."""
    if not location_name or not location_name.startswith(DECK_PREFIX):
        return None
    return db.query(Deck).filter(Deck.name == location_name[len(DECK_PREFIX):]).first()


def ensure_listed(
    db: Session, deck: Deck, scryfall_id: str | None, oracle_id: str | None, name: str | None, quantity: int = 1
) -> None:
    """Put a printing on a deck's list if it isn't there yet (does not commit)."""
    if not scryfall_id:
        return
    exists = db.query(DeckCard).filter(DeckCard.deck_id == deck.id, DeckCard.scryfall_id == scryfall_id).first()
    if not exists:
        db.add(DeckCard(deck_id=deck.id, scryfall_id=scryfall_id, oracle_id=oracle_id, name=name, quantity=quantity))
