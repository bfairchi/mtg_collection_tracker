import type { ScryfallCard } from "../types/scryfall";

const BASE = "/api/v1/scryfall";

async function req<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail ?? "Scryfall request failed");
  }
  return res.json();
}

/** Every paper printing for an exact card name */
export function getPrints(name: string): Promise<ScryfallCard[]> {
  return req(`/prints?name=${encodeURIComponent(name)}`);
}

/** Fuzzy search returning up to 20 card results */
export function searchScryfall(q: string): Promise<ScryfallCard[]> {
  return req(`/search?q=${encodeURIComponent(q)}`);
}
