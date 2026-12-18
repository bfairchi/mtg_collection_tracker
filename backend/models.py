from sqlalchemy import Boolean, Column, Float, ForeignKey, Integer, String, Text, DateTime, UniqueConstraint
from sqlalchemy.sql import func
from database import Base


class OwnedCard(Base):
    __tablename__ = "owned_cards"

    id = Column(Integer, primary_key=True, index=True)

    # --- Scryfall identity ---
    scryfall_id = Column(String, index=True)
    oracle_id = Column(String, index=True)
    illustration_id = Column(String, index=True)
    lang = Column(String, default="en")
    layout = Column(String)

    # --- Core card info ---
    name = Column(String, index=True)
    flavor_name = Column(String)         # e.g. "Godzilla, King of Monsters"

    # --- Gameplay ---
    mana_cost = Column(String)           # "{2}{R}{R}"
    cmc = Column(Float)                  # converted mana cost
    colors = Column(String)              # JSON array e.g. '["R","G"]'
    color_identity = Column(String)      # JSON array
    color_indicator = Column(String)     # JSON array
    type_line = Column(String)
    oracle_text = Column(Text)
    power = Column(String)
    toughness = Column(String)
    loyalty = Column(String)
    defense = Column(String)
    produced_mana = Column(String)       # JSON array
    keywords = Column(String)            # JSON array e.g. '["Flying","Haste"]'

    # --- Format legalities ---
    legalities = Column(Text)            # JSON object (all 20+ formats)

    # --- Print-specific ---
    set_code = Column(String, index=True)
    set_id = Column(String)
    set_name = Column(String)
    set_type = Column(String)
    collector_number = Column(String)
    released_at = Column(String)
    rarity = Column(String, index=True)  # common/uncommon/rare/mythic/special/bonus

    # --- Visual / production ---
    artist = Column(String, index=True)
    artist_ids = Column(String)          # JSON array
    border_color = Column(String)
    frame = Column(String)
    frame_effects = Column(String)       # JSON array
    security_stamp = Column(String)
    watermark = Column(String)
    full_art = Column(Boolean, default=False)
    textless = Column(Boolean, default=False)
    oversized = Column(Boolean, default=False)

    # --- Images (all image_uris fields) ---
    image_status = Column(String)
    image_uri_small = Column(String)
    image_uri_normal = Column(String)
    image_uri_large = Column(String)
    image_uri_png = Column(String)
    image_uri_art_crop = Column(String)
    image_uri_border_crop = Column(String)

    # --- Flavor text ---
    flavor_text = Column(Text)

    # --- Pricing snapshot at time of add ---
    price_usd = Column(String)
    price_usd_foil = Column(String)
    price_usd_etched = Column(String)
    price_eur = Column(String)
    price_eur_foil = Column(String)
    price_tix = Column(String)

    # --- External IDs ---
    tcgplayer_id = Column(Integer)
    tcgplayer_etched_id = Column(Integer)
    mtgo_id = Column(Integer)
    mtgo_foil_id = Column(Integer)
    arena_id = Column(Integer)
    cardmarket_id = Column(Integer)
    multiverse_ids = Column(String)      # JSON array

    # --- Boolean flags ---
    reserved = Column(Boolean, default=False)
    reprint = Column(Boolean, default=False)
    promo = Column(Boolean, default=False)
    digital = Column(Boolean, default=False)
    booster = Column(Boolean, default=False)
    story_spotlight = Column(Boolean, default=False)
    variation = Column(Boolean, default=False)
    variation_of = Column(String)
    game_changer = Column(Boolean, default=False)

    # --- Promo & finishes ---
    promo_types = Column(String)         # JSON array
    finishes = Column(String)            # JSON array e.g. '["foil","nonfoil"]'
    games = Column(String)               # JSON array e.g. '["paper","mtgo"]'

    # --- Ranks ---
    edhrec_rank = Column(Integer)
    penny_rank = Column(Integer)

    # --- Multi-face card data ---
    card_faces = Column(Text)            # full JSON for DFCs, splits, etc.

    # --- URIs (useful for linking back to Scryfall) ---
    scryfall_uri = Column(String)
    prints_search_uri = Column(String)
    rulings_uri = Column(String)

    # --- User-entered data ---
    foil = Column(Boolean, default=False)
    condition = Column(String, default="NM")   # NM, LP, MP, HP, DMG
    quantity = Column(Integer, default=1)
    location_type = Column(String, index=True) # "storage" | "deck"
    location_name = Column(String, index=True) # e.g. "Red Binder" or "Deck: Mono Red"
    notes = Column(Text)

    added_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class StorageLocation(Base):
    __tablename__ = "storage_locations"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, index=True)
    location_type = Column(String, default="binder")  # box, binder, other
    description = Column(Text)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Deck(Base):
    __tablename__ = "decks"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, index=True)
    format = Column(String)              # commander, modern, standard, etc.
    description = Column(Text)
    color = Column(String)               # hex like "#e94560"; card borders use it
    # Commander decks: the chosen commander printing, with name and art kept for the deck row
    commander_scryfall_id = Column(String)
    commander_name = Column(String)
    commander_image = Column(String)     # Scryfall art_crop URL
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class DeckCard(Base):
    """
    A printing on a deck's list, independent of where the physical copy is.
    One owned copy can be listed in several decks. Keyed by scryfall_id (the
    exact printing/art), so two arts of the same card can belong to different decks.
    """
    __tablename__ = "deck_cards"
    __table_args__ = (UniqueConstraint("deck_id", "scryfall_id"),)

    id = Column(Integer, primary_key=True, index=True)
    deck_id = Column(Integer, ForeignKey("decks.id", ondelete="CASCADE"), index=True, nullable=False)
    scryfall_id = Column(String, index=True, nullable=False)
    oracle_id = Column(String, index=True)
    name = Column(String)
    quantity = Column(Integer, default=1)
    added_at = Column(DateTime(timezone=True), server_default=func.now())
