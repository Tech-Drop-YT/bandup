import { adminClient } from "./supabase.ts";
import { sha1Hex, normalizeForMatch } from "./text.ts";

export type VaultItemInput = {
  item_type: string;
  original_text: string;
  corrected_text: string;
  explanation?: string;
  skill_tag?: string;
};

const VAULT_TYPES = new Set(["grammar", "vocabulary", "coherence", "task_response", "pronunciation", "fluency"]);

/** Cleans model vault items: valid type, non-empty, not identical, max 8, de-duplicated. */
export function cleanVaultItems(items: unknown, max = 8): VaultItemInput[] {
  if (!Array.isArray(items)) return [];
  const seen = new Set<string>();
  const out: VaultItemInput[] = [];
  for (const raw of items) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const original = String(r.original_text ?? "").trim().slice(0, 400);
    const corrected = String(r.corrected_text ?? "").trim().slice(0, 400);
    if (!original || !corrected || normalizeForMatch(original) === normalizeForMatch(corrected)) continue;
    const key = `${normalizeForMatch(original)}|${normalizeForMatch(corrected)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const type = String(r.item_type ?? "grammar").toLowerCase();
    out.push({
      item_type: VAULT_TYPES.has(type) ? type : "grammar",
      original_text: original,
      corrected_text: corrected,
      explanation: r.explanation ? String(r.explanation).slice(0, 500) : undefined,
      skill_tag: r.skill_tag ? String(r.skill_tag).slice(0, 80) : undefined,
    });
    if (out.length >= max) break;
  }
  return out;
}

/** Inserts vault items for a user, skipping ones they already have. Returns the stored rows. */
export async function saveVaultItems(userId: string, module: string, attemptId: string | null, items: VaultItemInput[]) {
  if (items.length === 0) return [];
  const rows = await Promise.all(
    items.map(async (i) => ({
      user_id: userId,
      source_attempt_id: attemptId,
      module,
      item_type: i.item_type,
      original_text: i.original_text,
      corrected_text: i.corrected_text,
      explanation: i.explanation ?? null,
      skill_tag: i.skill_tag ?? null,
      dedupe_key: await sha1Hex(`${normalizeForMatch(i.original_text)}|${normalizeForMatch(i.corrected_text)}`),
    })),
  );
  const { data, error } = await adminClient()
    .from("mistake_vault")
    .upsert(rows, { onConflict: "user_id,dedupe_key", ignoreDuplicates: true })
    .select("id, item_type, original_text, corrected_text, explanation, skill_tag, due_date");
  if (error) {
    console.error("[vault] insert failed", error.message);
    return [];
  }
  return data ?? [];
}

export async function bumpWeakness(userId: string, module: string, tag: string | null | undefined, attempts = 1, mistakes = 1) {
  if (!tag) return;
  const { error } = await adminClient().rpc("bump_weakness", {
    p_user: userId,
    p_module: module,
    p_skill_tag: tag,
    p_attempts: attempts,
    p_mistakes: mistakes,
  });
  if (error) console.error("[weakness] bump failed", error.message);
}
