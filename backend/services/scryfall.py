import asyncio
import json
import httpx
from typing import Any

SCRYFALL_BASE = "https://api.scryfall.com"
HEADERS = {"User-Agent": "mtg-collection-home/1.0", "Accept": "application/json"}


async def search_prints(name: str) -> list[dict]:
    """
    Return every paper printing of a card name (not just one per artwork).

    unique=prints is required: printings that share an illustration (extended
    art, borderless, promo/prerelease stamps, etc.) are distinct physical cards
    and would otherwise collapse into a single result. Follows pagination,
    since cards with many printings span several 175-card pages.
    """
    # Search by the front face only. Multi-face names don't match every printing:
    # e.g. the borderless reversible Marang River Regent is named
    # "Marang River Regent // Coil and Catch // Marang River Regent", so an exact
    # search on "Marang River Regent // Coil and Catch" silently drops it.
    front = name.split(" // ")[0].strip()
    url: str | None = f"{SCRYFALL_BASE}/cards/search"
    params: dict | None = {
        "q": f'!"{front}" game:paper',
        "unique": "prints",
        "order": "released",
        "dir": "asc",
    }
    results: list[dict] = []
    async with httpx.AsyncClient(headers=HEADERS, timeout=10) as client:
        while url:
            resp = await client.get(url, params=params)
            if resp.status_code == 404:
                break
            resp.raise_for_status()
            data = resp.json()
            results.extend(data.get("data", []))
            # next_page already contains the full query string
            url = data.get("next_page") if data.get("has_more") else None
            params = None
            if url:
                await asyncio.sleep(0.1)  # Scryfall asks for 50-100ms between requests
    return results


async def search_cards_fuzzy(name: str) -> list[dict]:
    """Fuzzy search returning up to 20 card names that match."""
    url = f"{SCRYFALL_BASE}/cards/search"
    params = {"q": name, "unique": "cards", "order": "name"}
    async with httpx.AsyncClient(headers=HEADERS, timeout=10) as client:
        resp = await client.get(url, params=params)
        if resp.status_code == 404:
            return []
        resp.raise_for_status()
        data = resp.json()
        return data.get("data", [])[:20]


async def get_card_by_id(scryfall_id: str) -> dict | None:
    """Fetch a single card by its Scryfall UUID."""
    url = f"{SCRYFALL_BASE}/cards/{scryfall_id}"
    async with httpx.AsyncClient(headers=HEADERS, timeout=10) as client:
        resp = await client.get(url)
        if resp.status_code == 404:
            return None
        resp.raise_for_status()
        return resp.json()


def flatten_card(card: dict[str, Any]) -> dict[str, Any]:
    """
    Flatten a Scryfall card object into the shape our DB expects.
    Arrays/objects stored as JSON strings. image_uris extracted to individual fields.
    For double-faced cards, falls back to card_faces[0] for display fields.
    """
    # For DFCs the top-level image_uris may be absent; fall back to face 0
    image_uris = card.get("image_uris") or {}
    card_faces = card.get("card_faces", [])
    if not image_uris and card_faces:
        image_uris = card_faces[0].get("image_uris", {})

    prices = card.get("prices", {})

    return {
        "scryfall_id": card.get("id"),
        "oracle_id": card.get("oracle_id"),
        "illustration_id": card.get("illustration_id"),
        "lang": card.get("lang", "en"),
        "layout": card.get("layout"),
        "name": card.get("name"),
        "flavor_name": card.get("flavor_name"),
        "mana_cost": card.get("mana_cost"),
        "cmc": card.get("cmc"),
        "colors": json.dumps(card.get("colors")) if card.get("colors") is not None else None,
        "color_identity": json.dumps(card.get("color_identity")) if card.get("color_identity") is not None else None,
        "color_indicator": json.dumps(card.get("color_indicator")) if card.get("color_indicator") is not None else None,
        "type_line": card.get("type_line"),
        "oracle_text": card.get("oracle_text"),
        "power": card.get("power"),
        "toughness": card.get("toughness"),
        "loyalty": card.get("loyalty"),
        "defense": card.get("defense"),
        "produced_mana": json.dumps(card.get("produced_mana")) if card.get("produced_mana") is not None else None,
        "keywords": json.dumps(card.get("keywords", [])),
        "legalities": json.dumps(card.get("legalities", {})),
        "set_code": card.get("set"),
        "set_id": card.get("set_id"),
        "set_name": card.get("set_name"),
        "set_type": card.get("set_type"),
        "collector_number": card.get("collector_number"),
        "released_at": card.get("released_at"),
        "rarity": card.get("rarity"),
        "artist": card.get("artist"),
        "artist_ids": json.dumps(card.get("artist_ids", [])),
        "border_color": card.get("border_color"),
        "frame": card.get("frame"),
        "frame_effects": json.dumps(card.get("frame_effects", [])),
        "security_stamp": card.get("security_stamp"),
        "watermark": card.get("watermark"),
        "full_art": card.get("full_art", False),
        "textless": card.get("textless", False),
        "oversized": card.get("oversized", False),
        "image_status": card.get("image_status"),
        "image_uri_small": image_uris.get("small"),
        "image_uri_normal": image_uris.get("normal"),
        "image_uri_large": image_uris.get("large"),
        "image_uri_png": image_uris.get("png"),
        "image_uri_art_crop": image_uris.get("art_crop"),
        "image_uri_border_crop": image_uris.get("border_crop"),
        "flavor_text": card.get("flavor_text"),
        "price_usd": prices.get("usd"),
        "price_usd_foil": prices.get("usd_foil"),
        "price_usd_etched": prices.get("usd_etched"),
        "price_eur": prices.get("eur"),
        "price_eur_foil": prices.get("eur_foil"),
        "price_tix": prices.get("tix"),
        "tcgplayer_id": card.get("tcgplayer_id"),
        "tcgplayer_etched_id": card.get("tcgplayer_etched_id"),
        "mtgo_id": card.get("mtgo_id"),
        "mtgo_foil_id": card.get("mtgo_foil_id"),
        "arena_id": card.get("arena_id"),
        "cardmarket_id": card.get("cardmarket_id"),
        "multiverse_ids": json.dumps(card.get("multiverse_ids", [])),
        "reserved": card.get("reserved", False),
        "reprint": card.get("reprint", False),
        "promo": card.get("promo", False),
        "digital": card.get("digital", False),
        "booster": card.get("booster", False),
        "story_spotlight": card.get("story_spotlight", False),
        "variation": card.get("variation", False),
        "variation_of": card.get("variation_of"),
        "game_changer": card.get("game_changer", False),
        "promo_types": json.dumps(card.get("promo_types", [])),
        "finishes": json.dumps(card.get("finishes", [])),
        "games": json.dumps(card.get("games", [])),
        "edhrec_rank": card.get("edhrec_rank"),
        "penny_rank": card.get("penny_rank"),
        "card_faces": json.dumps(card_faces) if card_faces else None,
        "scryfall_uri": card.get("scryfall_uri"),
        "prints_search_uri": card.get("prints_search_uri"),
        "rulings_uri": card.get("rulings_uri"),
    }
