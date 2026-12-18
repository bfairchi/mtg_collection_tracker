import json
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import Float, case, func, or_
from typing import Optional
from pydantic import BaseModel

from database import get_db
from models import OwnedCard
from schemas import OwnedCardCreate, OwnedCardOut, OwnedCardUpdate
from services.deck_lists import deck_for_location, ensure_listed, prune_orphan_listings

router = APIRouter(prefix="/cards", tags=["cards"])


@router.get("/search")
def search_owned(
    q: str = Query(..., description="Card name (partial or full)"),
    db: Session = Depends(get_db),
):
    """
    Search the local DB for owned cards matching the query.
    Returns matches sorted by name.
    """
    pattern = f"%{q}%"
    results = (
        db.query(OwnedCard)
        .filter(OwnedCard.name.ilike(pattern))
        .order_by(OwnedCard.name)
        .all()
    )
    return results


@router.get("/value")
def collection_value(db: Session = Depends(get_db)):
    """
    Total USD value of the collection: price x quantity per entry.
    Foil entries use the foil price (then etched), falling back to the non-foil
    price when Scryfall has none; non-foil entries fall back the other way.
    """
    usd = lambda col: func.cast(col, Float)  # prices are stored as text from Scryfall
    unit_price = case(
        (OwnedCard.foil == True,  # noqa: E712
         func.coalesce(usd(OwnedCard.price_usd_foil), usd(OwnedCard.price_usd_etched), usd(OwnedCard.price_usd))),
        else_=func.coalesce(usd(OwnedCard.price_usd), usd(OwnedCard.price_usd_foil), usd(OwnedCard.price_usd_etched)),
    )
    qty = func.coalesce(OwnedCard.quantity, 1)
    total, cards, unpriced = db.query(
        func.coalesce(func.sum(unit_price * qty), 0.0),
        func.coalesce(func.sum(qty), 0),
        func.coalesce(func.sum(case((unit_price.is_(None), qty), else_=0)), 0),
    ).one()
    return {"total_usd": round(total, 2), "card_count": cards, "unpriced_count": unpriced}


@router.get("/collection")
def get_collection(
    name: Optional[str] = Query(None),
    color: Optional[str] = Query(None, description="Single color letter: W,U,B,R,G"),
    type_line: Optional[str] = Query(None),
    rarity: Optional[str] = Query(None),
    set_code: Optional[str] = Query(None),
    artist: Optional[str] = Query(None),
    location_name: Optional[str] = Query(None),
    location_type: Optional[str] = Query(None),
    keyword: Optional[str] = Query(None),
    oracle_text: Optional[str] = Query(None),
    cmc_min: Optional[float] = Query(None),
    cmc_max: Optional[float] = Query(None),
    foil: Optional[bool] = Query(None),
    condition: Optional[str] = Query(None),
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
):
    """
    Browse/filter the full collection with optional filters.
    """
    q = db.query(OwnedCard)

    if name:
        q = q.filter(OwnedCard.name.ilike(f"%{name}%"))
    if color:
        q = q.filter(OwnedCard.colors.ilike(f'%"{color}"%'))
    if type_line:
        q = q.filter(OwnedCard.type_line.ilike(f"%{type_line}%"))
    if rarity:
        q = q.filter(OwnedCard.rarity == rarity)
    if set_code:
        q = q.filter(OwnedCard.set_code == set_code.lower())
    if artist:
        q = q.filter(OwnedCard.artist.ilike(f"%{artist}%"))
    if location_name:
        q = q.filter(OwnedCard.location_name.ilike(f"%{location_name}%"))
    if location_type:
        q = q.filter(OwnedCard.location_type == location_type)
    if keyword:
        q = q.filter(OwnedCard.keywords.ilike(f'%"{keyword}"%'))
    if oracle_text:
        q = q.filter(OwnedCard.oracle_text.ilike(f"%{oracle_text}%"))
    if cmc_min is not None:
        q = q.filter(OwnedCard.cmc >= cmc_min)
    if cmc_max is not None:
        q = q.filter(OwnedCard.cmc <= cmc_max)
    if foil is not None:
        q = q.filter(OwnedCard.foil == foil)
    if condition:
        q = q.filter(OwnedCard.condition == condition)

    total = q.count()
    results = q.order_by(OwnedCard.name).offset(skip).limit(limit).all()
    return {"total": total, "skip": skip, "limit": limit, "data": results}


@router.post("/", response_model=OwnedCardOut, status_code=201)
def add_card(card: OwnedCardCreate, db: Session = Depends(get_db)):
    """Add a card to the collection."""
    db_card = OwnedCard(**card.model_dump())
    db.add(db_card)
    deck = deck_for_location(db, card.location_name)
    if deck:
        ensure_listed(db, deck, card.scryfall_id, card.oracle_id, card.name)
    db.commit()
    db.refresh(db_card)
    return db_card


@router.get("/{card_id}", response_model=OwnedCardOut)
def get_card(card_id: int, db: Session = Depends(get_db)):
    card = db.query(OwnedCard).filter(OwnedCard.id == card_id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    return card


@router.patch("/{card_id}", response_model=OwnedCardOut)
def update_card(card_id: int, update: OwnedCardUpdate, db: Session = Depends(get_db)):
    card = db.query(OwnedCard).filter(OwnedCard.id == card_id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    for field, value in update.model_dump(exclude_unset=True).items():
        setattr(card, field, value)
    deck = deck_for_location(db, card.location_name)
    if deck:
        ensure_listed(db, deck, card.scryfall_id, card.oracle_id, card.name)
    db.commit()
    db.refresh(card)
    return card


class MoveRequest(BaseModel):
    location_type: str
    location_name: str
    quantity: Optional[int] = None  # how many copies to move; default all


_NOT_COPIED = {"id", "added_at", "updated_at", "quantity", "location_type", "location_name"}


@router.post("/{card_id}/move")
def move_card(card_id: int, req: MoveRequest, db: Session = Depends(get_db)):
    """
    Move some or all copies of an entry to another location or deck.

    Copies are merged into an existing entry at the destination with the same
    printing, foil and condition; otherwise a new entry is created. The source
    entry is deleted when all its copies leave.
    Returns {source: card | null, destination: card, destination_created: bool}.
    """
    src = db.query(OwnedCard).filter(OwnedCard.id == card_id).first()
    if not src:
        raise HTTPException(status_code=404, detail="Card not found")
    dest_name = req.location_name.strip()
    if not dest_name:
        raise HTTPException(status_code=422, detail="Destination is required")
    if dest_name == src.location_name:
        raise HTTPException(status_code=422, detail="Card is already in that location")

    have = src.quantity or 1
    count = have if req.quantity is None else req.quantity
    if count < 1:
        raise HTTPException(status_code=422, detail="Quantity must be at least 1")
    if count > have:
        raise HTTPException(status_code=422, detail=f"Only {have} cop{'y' if have == 1 else 'ies'} to move")

    dest = (
        db.query(OwnedCard)
        .filter(
            OwnedCard.location_name == dest_name,
            OwnedCard.scryfall_id == src.scryfall_id,
            OwnedCard.foil == src.foil,
            OwnedCard.condition == src.condition,
            OwnedCard.id != src.id,
        )
        .first()
    )
    created = dest is None

    if dest is not None:
        dest.quantity = (dest.quantity or 0) + count
    elif count == have:
        # Whole entry moves and nothing to merge into: just relocate it
        dest = src
        dest.location_type = req.location_type
        dest.location_name = dest_name
    else:
        dest = OwnedCard(
            **{c.name: getattr(src, c.name) for c in OwnedCard.__table__.columns if c.name not in _NOT_COPIED},
            quantity=count,
            location_type=req.location_type,
            location_name=dest_name,
        )
        db.add(dest)

    # Moving a copy into a deck puts the card on that deck's list.
    # Moving it out keeps it listed: the deck still uses the card.
    deck = deck_for_location(db, dest_name)
    if deck:
        ensure_listed(db, deck, src.scryfall_id, src.oracle_id, src.name)

    source_left = None
    if dest is not src:
        if count == have:
            db.delete(src)
        else:
            src.quantity = have - count
            source_left = src

    db.commit()
    db.refresh(dest)
    if source_left is not None:
        db.refresh(source_left)
    return {
        "source": OwnedCardOut.model_validate(source_left) if source_left is not None else None,
        "destination": OwnedCardOut.model_validate(dest),
        # A relocated entry keeps its id, so callers should treat it as an update
        "destination_created": created and dest is not src,
    }


@router.delete("/{card_id}", status_code=204)
def delete_card(card_id: int, db: Session = Depends(get_db)):
    card = db.query(OwnedCard).filter(OwnedCard.id == card_id).first()
    if not card:
        raise HTTPException(status_code=404, detail="Card not found")
    db.delete(card)
    db.flush()
    prune_orphan_listings(db, [card.scryfall_id])  # last copy gone: no deck uses it anymore
    db.commit()
