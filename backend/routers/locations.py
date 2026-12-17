from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from database import get_db
from models import StorageLocation, OwnedCard
from schemas import StorageLocationCreate, StorageLocationOut

router = APIRouter(prefix="/locations", tags=["locations"])


@router.get("/", response_model=list[StorageLocationOut])
def list_locations(db: Session = Depends(get_db)):
    return db.query(StorageLocation).order_by(StorageLocation.name).all()


@router.post("/", response_model=StorageLocationOut, status_code=201)
def create_location(loc: StorageLocationCreate, db: Session = Depends(get_db)):
    existing = db.query(StorageLocation).filter(StorageLocation.name == loc.name).first()
    if existing:
        raise HTTPException(status_code=409, detail=f"Location '{loc.name}' already exists")
    db_loc = StorageLocation(**loc.model_dump())
    db.add(db_loc)
    db.commit()
    db.refresh(db_loc)
    return db_loc


@router.delete("/{location_id}", status_code=204)
def delete_location(location_id: int, db: Session = Depends(get_db)):
    loc = db.query(StorageLocation).filter(StorageLocation.id == location_id).first()
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")
    db.delete(loc)
    db.commit()


@router.get("/{location_name}/cards")
def cards_in_location(location_name: str, db: Session = Depends(get_db)):
    cards = (
        db.query(OwnedCard)
        .filter(OwnedCard.location_name == location_name)
        .order_by(OwnedCard.name)
        .all()
    )
    return cards
