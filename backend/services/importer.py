"""
Parse and resolve pasted decklists / card lists (Moxfield, Archidekt, ManaBox style):

    4 Lightning Bolt (2X2) 117 *F*
    20 Mountain
    1x Pyroblast
    SIDEBOARD:

Each line resolves to an exact Scryfall printing via set code + collector number.
"""
import asyncio
import re
from dataclasses import dataclass, field

import httpx

from services.scryfall import HEADERS, SCRYFALL_BASE

LINE_RE = re.compile(
    r"^\s*(?P<qty>\d+)\s*x?\s+"          # "1 " / "4x "
    r"(?P<name>.+?)"                     # card name (may contain " / " for DFCs)
    r"(?:\s+\((?P<set>[A-Za-z0-9]+)\)"   # " (MH3)"
    r"(?:\s+(?P<cn>[^\s*]+))?)?"         # " 300" / " SHM-35" / " 42★"
    r"(?P<flags>(?:\s+\*[A-Za-z]+\*)*)"  # " *F*" / " *E*"
    r"\s*$"
)
SECTION_RE = re.compile(r"^\s*(?://\s*)?([A-Za-z][A-Za-z ]*):?\s*$")
COLLECTION_BATCH = 75  # Scryfall /cards/collection limit


@dataclass
class ParsedLine:
    line_no: int
    raw: str
    qty: int
    name: str
    set_code: str | None
    collector_number: str | None
    foil: bool
    etched: bool
    section: str
    card: dict | None = None
    status: str = "pending"  # ok | fallback | not_found
    message: str = ""


@dataclass
class ParseResult:
    lines: list[ParsedLine] = field(default_factory=list)
    errors: list[dict] = field(default_factory=list)  # lines we couldn't read at all


def parse_list(text: str) -> ParseResult:
    result = ParseResult()
    section = "main"
    for i, raw in enumerate(text.splitlines(), start=1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        m = LINE_RE.match(line)
        if not m:
            sec = SECTION_RE.match(line)
            if sec:
                section = sec.group(1).strip().lower()
            else:
                result.errors.append({"line_no": i, "line": line, "message": "Could not read this line"})
            continue
        flags = m.group("flags").upper()
        result.lines.append(
            ParsedLine(
                line_no=i,
                raw=line,
                qty=int(m.group("qty")),
                name=m.group("name").strip(),
                set_code=(m.group("set") or "").lower() or None,
                collector_number=m.group("cn"),
                foil="*F*" in flags or "*E*" in flags,
                etched="*E*" in flags,
                section=section,
            )
        )
    return result


def _front_name(name: str) -> str:
    """'Fire / Ice' -> 'Fire'"""
    return re.split(r"\s+//?\s+", name)[0].strip()


async def _collection(client: httpx.AsyncClient, identifiers: list[dict]) -> list[dict]:
    """POST /cards/collection in batches; returns found cards (order not guaranteed)."""
    found: list[dict] = []
    for start in range(0, len(identifiers), COLLECTION_BATCH):
        if start:
            await asyncio.sleep(0.1)
        resp = await client.post(
            f"{SCRYFALL_BASE}/cards/collection",
            json={"identifiers": identifiers[start : start + COLLECTION_BATCH]},
        )
        resp.raise_for_status()
        found.extend(resp.json().get("data", []))
    return found


async def _named(client: httpx.AsyncClient, **params) -> dict | None:
    await asyncio.sleep(0.1)
    resp = await client.get(f"{SCRYFALL_BASE}/cards/named", params=params)
    if resp.status_code == 404:
        return None
    resp.raise_for_status()
    return resp.json()


async def resolve(lines: list[ParsedLine]) -> None:
    """Attach a Scryfall card to each line, in place."""
    async with httpx.AsyncClient(headers=HEADERS, timeout=20) as client:
        # 1) Exact printings by set + collector number
        exact = [l for l in lines if l.set_code and l.collector_number]
        if exact:
            keys = {(l.set_code, l.collector_number.lower()) for l in exact}
            cards = await _collection(
                client, [{"set": s, "collector_number": cn} for s, cn in keys]
            )
            by_key = {(c["set"].lower(), c["collector_number"].lower()): c for c in cards}
            for l in exact:
                card = by_key.get((l.set_code, l.collector_number.lower()))
                if card:
                    l.card, l.status = card, "ok"

        # 2) Name-only lines: Scryfall's default printing
        name_only = [l for l in lines if not l.set_code]
        if name_only:
            names = {_front_name(l.name).lower() for l in name_only}
            cards = await _collection(client, [{"name": n} for n in names])
            by_name: dict[str, dict] = {}
            for c in cards:
                by_name[c["name"].lower()] = c
                by_name[_front_name(c["name"]).lower()] = c
            for l in name_only:
                card = by_name.get(_front_name(l.name).lower())
                if card:
                    l.card, l.status = card, "fallback"
                    l.message = f"No set given; used {card['set'].upper()} #{card['collector_number']}"

        # 3) Anything still unresolved: same name in that set, then any printing
        for l in lines:
            if l.card:
                continue
            front = _front_name(l.name)
            card = None
            if l.set_code:
                card = await _named(client, exact=front, set=l.set_code)
            if card and l.collector_number and card["collector_number"].lower() == l.collector_number.lower():
                # Exact printing after all (batch lookup misses some, e.g. PLST "SHM-35")
                l.card, l.status = card, "ok"
                continue
            if card:
                l.message = f"#{l.collector_number} not found in {l.set_code.upper()}; used #{card['collector_number']}"
            else:
                card = await _named(client, fuzzy=front)
                if card:
                    l.message = (
                        f"{l.set_code.upper()} #{l.collector_number} not found; "
                        if l.set_code
                        else ""
                    ) + f"used {card['set'].upper()} #{card['collector_number']}"
            if card:
                l.card, l.status = card, "fallback"
            else:
                l.status, l.message = "not_found", "No matching card on Scryfall"
