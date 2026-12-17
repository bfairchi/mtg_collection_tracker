from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database import get_db
from models import Deck, OwnedCard
from schemas import DeckCreate, DeckOut

router = APIRouter(prefix="/decks", tags=["decks"])


@router.get("/", response_model=list[DeckOut])
def list_decks(db: Session = Depends(get_db)):
    return db.query(Deck).order_by(Deck.name).all()


@router.post("/", response_model=DeckOut, status_code=201)
def create_deck(deck: DeckCreate, db: Session = Depends(get_db)):
    existing = db.query(Deck).filter(Deck.name == deck.name).first()
    if existing:
        return existing  # idempotent — return existing deck if name matches
    db_deck = Deck(**deck.model_dump())
    db.add(db_deck)
    db.commit()
    db.refresh(db_deck)
    return db_deck


@router.get("/{deck_name}/cards")
def cards_in_deck(deck_name: str, db: Session = Depends(get_db)):
    location_name = f"Deck: {deck_name}"
    cards = (
        db.query(OwnedCard)
        .filter(OwnedCard.location_name == location_name)
        .order_by(OwnedCard.name)
        .all()
    )
    return cards


@router.delete("/{deck_id}", status_code=204)
def delete_deck(deck_id: int, db: Session = Depends(get_db)):
    deck = db.query(Deck).filter(Deck.id == deck_id).first()
    if not deck:
        raise HTTPException(status_code=404, detail="Deck not found")
    db.delete(deck)
    db.commit()
