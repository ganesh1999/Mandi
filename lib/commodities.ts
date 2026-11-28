/** Canonical commodity keys used in inventory + ledger */

export const COMMODITY_ALIASES: Record<string, string> = {
  apple: "apple",
  seb: "apple",
  sef: "apple",
  safarchand: "apple",
  "safed chand": "apple",
  "safedchand": "apple",
  banana: "banana",
  kela: "banana",
  kele: "banana",
  mango: "mango",
  aam: "mango",
  milk: "milk",
  doodh: "milk",
  dudh: "milk",
  marigold: "marigold",
  genda: "marigold",
  rose: "rose",
  gulaab: "rose",
  gulab: "rose",
  carrot: "carrot",
  gajar: "carrot",
};

export const DEFAULT_UNITS: Record<string, string> = {
  apple: "kg",
  banana: "kg",
  mango: "kg",
  milk: "liter",
  marigold: "bunch",
  rose: "bunch",
  carrot: "kg",
};

export function normalizeToken(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

/** Map spoken/typed name → canonical inventory commodity */
export function resolveCommodity(raw: string): string {
  const key = normalizeToken(raw);
  if (!key) return "unknown";
  if (COMMODITY_ALIASES[key]) return COMMODITY_ALIASES[key];
  // try without spaces
  const compact = key.replace(/\s+/g, "");
  if (COMMODITY_ALIASES[compact]) return COMMODITY_ALIASES[compact];
  return key;
}

export function defaultUnitFor(commodity: string): string {
  const canonical = resolveCommodity(commodity);
  return DEFAULT_UNITS[canonical] || "kg";
}

export function aliasesFor(canonical: string): string[] {
  const c = resolveCommodity(canonical);
  return Object.entries(COMMODITY_ALIASES)
    .filter(([, v]) => v === c)
    .map(([k]) => k);
}
