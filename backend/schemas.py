from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class OwnedCardCreate(BaseModel):
    # Scryfall identity
    scryfall_id: str
    oracle_id: Optional[str] = None
    illustration_id: Optional[str] = None
    lang: Optional[str] = "en"
    layout: Optional[str] = None

    # Core
    name: str
    flavor_name: Optional[str] = None

    # Gameplay
    mana_cost: Optional[str] = None
    cmc: Optional[float] = None
    colors: Optional[str] = None
    color_identity: Optional[str] = None
    color_indicator: Optional[str] = None
    type_line: Optional[str] = None
    oracle_text: Optional[str] = None
    power: Optional[str] = None
    toughness: Optional[str] = None
    loyalty: Optional[str] = None
    defense: Optional[str] = None
    produced_mana: Optional[str] = None
    keywords: Optional[str] = None

    # Legalities
    legalities: Optional[str] = None

    # Print
    set_code: Optional[str] = None
    set_id: Optional[str] = None
    set_name: Optional[str] = None
    set_type: Optional[str] = None
    collector_number: Optional[str] = None
    released_at: Optional[str] = None
    rarity: Optional[str] = None

    # Visual
    artist: Optional[str] = None
    artist_ids: Optional[str] = None
    border_color: Optional[str] = None
    frame: Optional[str] = None
    frame_effects: Optional[str] = None
    security_stamp: Optional[str] = None
    watermark: Optional[str] = None
    full_art: Optional[bool] = False
    textless: Optional[bool] = False
    oversized: Optional[bool] = False

    # Images
    image_status: Optional[str] = None
    image_uri_small: Optional[str] = None
    image_uri_normal: Optional[str] = None
    image_uri_large: Optional[str] = None
    image_uri_png: Optional[str] = None
    image_uri_art_crop: Optional[str] = None
    image_uri_border_crop: Optional[str] = None

    # Flavor
    flavor_text: Optional[str] = None

    # Prices
    price_usd: Optional[str] = None
    price_usd_foil: Optional[str] = None
    price_usd_etched: Optional[str] = None
    price_eur: Optional[str] = None
    price_eur_foil: Optional[str] = None
    price_tix: Optional[str] = None

    # External IDs
    tcgplayer_id: Optional[int] = None
    tcgplayer_etched_id: Optional[int] = None
    mtgo_id: Optional[int] = None
    mtgo_foil_id: Optional[int] = None
    arena_id: Optional[int] = None
    cardmarket_id: Optional[int] = None
    multiverse_ids: Optional[str] = None

    # Flags
    reserved: Optional[bool] = False
    reprint: Optional[bool] = False
    promo: Optional[bool] = False
    digital: Optional[bool] = False
    booster: Optional[bool] = False
    story_spotlight: Optional[bool] = False
    variation: Optional[bool] = False
    variation_of: Optional[str] = None
    game_changer: Optional[bool] = False
    promo_types: Optional[str] = None
    finishes: Optional[str] = None
    games: Optional[str] = None

    # Ranks
    edhrec_rank: Optional[int] = None
    penny_rank: Optional[int] = None

    # Multi-face
    card_faces: Optional[str] = None

    # URIs
    scryfall_uri: Optional[str] = None
    prints_search_uri: Optional[str] = None
    rulings_uri: Optional[str] = None

    # User data
    foil: Optional[bool] = False
    condition: Optional[str] = "NM"
    quantity: Optional[int] = 1
    location_type: str
    location_name: str
    notes: Optional[str] = None


class OwnedCardUpdate(BaseModel):
    foil: Optional[bool] = None
    condition: Optional[str] = None
    quantity: Optional[int] = None
    location_type: Optional[str] = None
    location_name: Optional[str] = None
    notes: Optional[str] = None


class OwnedCardOut(OwnedCardCreate):
    id: int
    added_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class StorageLocationCreate(BaseModel):
    name: str
    location_type: Optional[str] = "binder"
    description: Optional[str] = None


class StorageLocationOut(StorageLocationCreate):
    id: int
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


HEX_COLOR = r"^#[0-9a-fA-F]{6}$"


class DeckCreate(BaseModel):
    name: str
    format: Optional[str] = None
    description: Optional[str] = None
    color: str = Field(pattern=HEX_COLOR)


class DeckUpdate(BaseModel):
    name: Optional[str] = None
    format: Optional[str] = None
    description: Optional[str] = None
    color: Optional[str] = Field(default=None, pattern=HEX_COLOR)
    # A printing owned in (or listed for) the deck; null clears the commander
    commander_scryfall_id: Optional[str] = None


class DeckOut(BaseModel):
    id: int
    name: str
    format: Optional[str] = None
    description: Optional[str] = None
    color: Optional[str] = None
    commander_scryfall_id: Optional[str] = None
    commander_name: Optional[str] = None
    commander_image: Optional[str] = None
    # Copies stored in the deck, by quantity
    card_count: int = 0
    # All cards associated with the deck: stored in it plus listed cards stored elsewhere
    total_count: int = 0
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}
