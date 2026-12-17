from fastapi import APIRouter, HTTPException, Query
from services.scryfall import search_prints, search_cards_fuzzy, flatten_card

router = APIRouter(prefix="/scryfall", tags=["scryfall"])


@router.get("/prints")
async def get_prints(name: str = Query(..., description="Exact card name")):
    """
    Return every paper printing for a given card name from Scryfall.
    Used to populate the art selection grid.
    """
    results = await search_prints(name)
    if not results:
        raise HTTPException(status_code=404, detail=f"No printings found for '{name}'")
    return [flatten_card(c) for c in results]


@router.get("/search")
async def search(q: str = Query(..., description="Fuzzy card name search")):
    """
    Fuzzy search Scryfall for card names matching q.
    Returns up to 20 results with full flattened data.
    """
    results = await search_cards_fuzzy(q)
    return [flatten_card(c) for c in results]
