"""Small in-place SQLite upgrades for databases created by older versions."""
import random
from sqlalchemy import inspect, text
from sqlalchemy.engine import Connection, Engine

from models import DeckCard

# Assigned in order to decks that predate deck colors
DEFAULT_DECK_COLORS = [
    "#e94560", "#3b82f6", "#22c55e", "#f59e0b", "#a855f7",
    "#14b8a6", "#ec4899", "#f97316", "#84cc16", "#6366f1",
]


def pick_free_color(used: set[str]) -> str:
    """First preset color no deck uses, else a random unused one. `used` is lowercase."""
    for c in DEFAULT_DECK_COLORS:
        if c not in used:
            return c
    while True:
        c = f"#{random.randrange(0x1000000):06x}"
        if c not in used:
            return c


def _deck_cards_by_printing(conn: Connection) -> None:
    """
    First deck_cards version was keyed by oracle_id (any art of a card).
    Rebuild it keyed by scryfall_id so each printing has its own decks.
    """
    if "scryfall_id" in {c["name"] for c in inspect(conn).get_columns("deck_cards")}:
        return
    conn.execute(text("ALTER TABLE deck_cards RENAME TO deck_cards_v1"))
    for ix in inspect(conn).get_indexes("deck_cards_v1"):
        conn.execute(text(f'DROP INDEX IF EXISTS "{ix["name"]}"'))
    DeckCard.__table__.create(conn)
    # A listed card with a copy stored in that deck: list that printing
    conn.execute(text("""
        INSERT OR IGNORE INTO deck_cards (deck_id, scryfall_id, oracle_id, name, quantity, added_at)
        SELECT v.deck_id, c.scryfall_id, v.oracle_id, MIN(c.name), SUM(COALESCE(c.quantity, 1)), MIN(v.added_at)
        FROM deck_cards_v1 v
        JOIN decks d ON d.id = v.deck_id
        JOIN owned_cards c ON c.oracle_id = v.oracle_id AND c.location_name = 'Deck: ' || d.name
        WHERE c.scryfall_id IS NOT NULL
        GROUP BY v.deck_id, c.scryfall_id
    """))
    # Listed but stored elsewhere (shared): list every printing owned
    conn.execute(text("""
        INSERT OR IGNORE INTO deck_cards (deck_id, scryfall_id, oracle_id, name, quantity, added_at)
        SELECT v.deck_id, c.scryfall_id, v.oracle_id, MIN(c.name), MAX(v.quantity), MIN(v.added_at)
        FROM deck_cards_v1 v
        JOIN decks d ON d.id = v.deck_id
        JOIN owned_cards c ON c.oracle_id = v.oracle_id
        WHERE c.scryfall_id IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM owned_cards h
            WHERE h.oracle_id = v.oracle_id AND h.location_name = 'Deck: ' || d.name
          )
        GROUP BY v.deck_id, c.scryfall_id
    """))
    conn.execute(text("DROP TABLE deck_cards_v1"))


def run(engine: Engine) -> None:
    insp = inspect(engine)
    with engine.begin() as conn:
        _deck_cards_by_printing(conn)
        deck_cols = {c["name"] for c in insp.get_columns("decks")}
        for col, sql_type in (
            ("color", "VARCHAR"),
            ("commander_scryfall_id", "VARCHAR"),
            ("commander_name", "VARCHAR"),
            ("commander_image", "VARCHAR"),
        ):
            if col not in deck_cols:
                conn.execute(text(f"ALTER TABLE decks ADD COLUMN {col} {sql_type}"))

        # Give every deck without a color one from the palette
        uncolored = conn.execute(text("SELECT id FROM decks WHERE color IS NULL ORDER BY id")).fetchall()
        if uncolored:
            used = {
                c.lower() for (c,) in conn.execute(text("SELECT color FROM decks WHERE color IS NOT NULL"))
            }
            for (deck_id,) in uncolored:
                color = pick_free_color(used)
                used.add(color)
                conn.execute(text("UPDATE decks SET color = :c WHERE id = :id"), {"c": color, "id": deck_id})

        # Printings physically in a deck are on that deck's list
        conn.execute(text("""
            INSERT OR IGNORE INTO deck_cards (deck_id, scryfall_id, oracle_id, name, quantity)
            SELECT d.id, c.scryfall_id, MIN(c.oracle_id), MIN(c.name), SUM(COALESCE(c.quantity, 1))
            FROM owned_cards c JOIN decks d ON c.location_name = 'Deck: ' || d.name
            WHERE c.scryfall_id IS NOT NULL
            GROUP BY d.id, c.scryfall_id
        """))
