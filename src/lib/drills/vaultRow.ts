import type { VaultCard } from "./types";

/**
 * Turns a raw public.mistake_vault row into a VaultCard. Rows written by the older app keep
 * the fix in `improved_text` (and the module in `source_module`) with corrected_text empty,
 * which showed up as a blank answer in drills. Rows still without a usable fix return null.
 */
export function vaultRowToCard<T extends VaultCard = VaultCard>(row: Record<string, unknown>): T | null {
  const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const original = text(row.original_text) || text(row.original) || text(row.mistake_text);
  const corrected = text(row.corrected_text) || text(row.improved_text) || text(row.corrected);
  const card = {
    ...row,
    id: String(row.id ?? ""),
    module: text(row.module) || text(row.source_module) || "writing",
    item_type: text(row.item_type) || text(row.category) || "grammar",
    original_text: original,
    corrected_text: corrected,
    explanation: text(row.explanation) || null,
    skill_tag: text(row.skill_tag) || null,
  } as unknown as T;
  return isUsableCard(card) ? card : null;
}

const words = (s: string) =>
  s
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, ""))
    .filter(Boolean)
    .join(" ");

/** Both sides have real words and they differ, so every exercise has a visible right answer. */
export function isUsableCard(card: Pick<VaultCard, "original_text" | "corrected_text">): boolean {
  const o = words(String(card.original_text ?? ""));
  const c = words(String(card.corrected_text ?? ""));
  return o.length > 0 && c.length > 0 && o !== c;
}
