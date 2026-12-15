// listening-audio: makes the Listening recordings with Microsoft Azure Speech (neural voices)
// and stores them in the public "listening-audio" bucket. An admin tool, not called by the app.
//
// POST (Authorization: Bearer <LISTENING_ADMIN_TOKEN>)
//   { "mode": "all" }            every bundled test + every Listening row in tests_bank
//   { "mode": "missing" }        only what has no Azure recording yet
//   { "mode": "id", "id": "…" }  one bundled key or tests_bank id
//   { "mode": "voices" }         lists the English voices your Azure region offers
// Optional: "versions": 4 (accent versions per script, default 4), "limit": 8 (recordings per
// call, default 8). "missing": call again until the reply's "remaining" is 0. "all": pass the
// reply's "next_offset" as "offset" in the next call until "remaining" is 0.
//
// Secrets: AZURE_SPEECH_KEY, AZURE_SPEECH_REGION (e.g. "eastus"), LISTENING_ADMIN_TOKEN (any long
// password you choose). Deploy with --no-verify-jwt (it checks the admin token itself).
//
// Output:
//   bundled/<key>-az<stamp>-<fingerprint>.mp3 + bundled/manifest.json  for tests that ship inside the app; the app
//     downloads these once, checks each one was made from the same script, and caches it.
//   <tests_bank id>-az<stamp>-<fingerprint>.mp3          for tests_bank rows; audio_url is set.
// Accent versions: version 0 is the file above; versions 1..N-1 are other accents (British,
// Australian, American, Irish, Canadian, New Zealand), saved as "<key>~<v>" in bundled/manifest.json
// for bundled tests AND tests_bank rows. The app plays the next version on each attempt.
// <fingerprint> is a hash of the script's words: the app plays a file only if it matches the
// script the test's questions come from, so audio and questions can't drift apart.
// The script is always the one the questions are written from: scripts.json for bundled tests
// (a copy of src/content/listening/scripts.json), passage_or_prompt for tests_bank rows.

import scriptsFile from "./scripts.json" with { type: "json" };
import { HttpError, json, readJson, requireEnv, serve } from "../_shared/http.ts";
import { adminClient } from "../_shared/supabase.ts";
import { baseAccent, fingerprint, seeded, ssml, turns, versionVoices, type Item } from "./ssml.ts";

type Entry = { script: string; say?: Record<string, string>; azure?: Record<string, string[]>; lang?: string; cast?: Record<string, string> };
type ManifestEntry = { file: string; url: string; fingerprint: string; voices: Record<string, string>; seconds: number; updated: string; accent?: string };
/** A recording to make: version 0 is the script's own voices, 1.. are other accents. */
type Job = Item & { version: number; accent: string; lang?: string; cast?: Record<string, string> };

const BUCKET = "listening-audio";
const BUNDLED = (scriptsFile as { tests: Record<string, Entry> }).tests;
const FORMAT = "audio-24khz-96kbitrate-mono-mp3";
const BITRATE = 96_000;
// tests_bank rows: narrator first, then one voice per new speaker (female/male alternating).
const AUTO: string[][] = [
  ["en-GB-AdaMultilingualNeural", "en-GB-SoniaNeural"],
  ["en-GB-OllieMultilingualNeural", "en-GB-RyanNeural"],
  ["en-US-Ava:DragonHDLatestNeural", "en-US-AvaMultilingualNeural", "en-US-AvaNeural"],
  ["en-US-Andrew:DragonHDLatestNeural", "en-US-AndrewMultilingualNeural", "en-US-GuyNeural"],
];

async function azure(body: string): Promise<{ ok: true; mp3: Uint8Array } | { ok: false; status: number; text: string }> {
  const region = requireEnv("AZURE_SPEECH_REGION").trim();
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": requireEnv("AZURE_SPEECH_KEY").trim(),
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": FORMAT,
        "User-Agent": "bandup-listening-audio",
      },
      body,
    });
    if (res.ok) return { ok: true, mp3: new Uint8Array(await res.arrayBuffer()) };
    const text = (await res.text()).slice(0, 300);
    if (res.status === 401 || res.status === 403) throw new HttpError(502, "azure_auth", `Azure rejected the key or region (HTTP ${res.status}). Check AZURE_SPEECH_KEY and AZURE_SPEECH_REGION.`);
    if (res.status === 429 && attempt < 2) {
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
      continue;
    }
    return { ok: false, status: res.status, text };
  }
  return { ok: false, status: 429, text: "rate limited" };
}

/** Tries the best voice for every speaker, then the next best, and so on (HD voices aren't in every region or tier). */
async function synthesize(item: Item): Promise<{ mp3: Uint8Array; voices: Record<string, string>; notes: string[] }> {
  const speakers = [...new Set(turns(item.script).map((t) => t.speaker))];
  const lists: Record<string, string[]> = {};
  speakers.forEach((s, i) => (lists[s] = item.voices[s] ?? item.voices.narrator ?? AUTO[i % AUTO.length]));
  const depth = Math.max(...Object.values(lists).map((l) => l.length));
  const notes: string[] = [];
  for (let level = 0; level < depth; level++) {
    const chosen = Object.fromEntries(Object.entries(lists).map(([s, l]) => [s, l[Math.min(level, l.length - 1)]]));
    const out = await azure(ssml(item, (s) => chosen[s], seeded(item.key)));
    if (out.ok) return { mp3: out.mp3, voices: chosen, notes };
    notes.push(`${Object.values(chosen).join(" + ")}: HTTP ${out.status} ${out.text}`);
  }
  throw new HttpError(502, "azure_failed", `Azure could not voice ${item.key}: ${notes.join(" | ")}`);
}

const stamp = () => new Date().toISOString().replace(/\D/g, "").slice(0, 14);

async function upload(path: string, bytes: Uint8Array, type: string, cache: string): Promise<string> {
  const storage = adminClient().storage.from(BUCKET);
  const { error } = await storage.upload(path, bytes, { contentType: type, upsert: true, cacheControl: cache });
  if (error) throw new HttpError(500, "upload_failed", `Upload ${path} failed: ${error.message}`);
  return storage.getPublicUrl(path).data.publicUrl;
}

async function readManifest(): Promise<Record<string, ManifestEntry>> {
  const { data } = await adminClient().storage.from(BUCKET).download("bundled/manifest.json");
  if (!data) return {};
  try {
    return JSON.parse(await data.text());
  } catch {
    return {};
  }
}

const SCRIPT_KEYS = ["transcript", "script", "audio_script", "audio_transcript", "tapescript"];
/** Same rules as the app (src/lib/tests.ts listeningScript). */
function rowScript(row: Record<string, unknown>): string | null {
  const c = row.content_json && typeof row.content_json === "object" ? (row.content_json as Record<string, unknown>) : {};
  for (const k of SCRIPT_KEYS) {
    const v = c[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (Array.isArray(v) && v.length) {
      const lines = v
        .map((t) => (t && typeof t === "object" ? (t as Record<string, string>) : { text: String(t) }))
        .map((t) => (t.speaker ? `${t.speaker}: ${t.text ?? t.line ?? ""}` : `${t.text ?? t.line ?? ""}`).trim())
        .filter(Boolean);
      if (lines.length) return lines.join("\n");
    }
  }
  const text = String(row.passage_or_prompt ?? "").trim();
  if (text.split(/\s+/).length >= 40) return text;
  return BUNDLED[String(row.id)]?.script ?? null;
}

serve(async (req) => {
  const admin = Deno.env.get("LISTENING_ADMIN_TOKEN");
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!admin) throw new HttpError(500, "missing_secret", "Set the LISTENING_ADMIN_TOKEN secret first.");
  if (token !== admin) throw new HttpError(401, "unauthorized", "Wrong admin token.");

  const body = await readJson<{ mode?: string; id?: string; versions?: number; limit?: number; offset?: number }>(req);
  const mode = body.mode ?? "missing";

  if (mode === "voices") {
    const region = requireEnv("AZURE_SPEECH_REGION").trim();
    const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/voices/list`, {
      headers: { "Ocp-Apim-Subscription-Key": requireEnv("AZURE_SPEECH_KEY").trim() },
    });
    if (!res.ok) throw new HttpError(502, "azure_auth", `Azure voices list failed: HTTP ${res.status}`);
    const all = (await res.json()) as { ShortName: string; Gender: string; Locale: string; StyleList?: string[]; VoiceType?: string }[];
    return json({ region, voices: all.filter((v) => /^en-(GB|US|AU|IE|CA|NZ)/.test(v.Locale)).map((v) => ({ name: v.ShortName, gender: v.Gender, type: v.VoiceType, styles: v.StyleList ?? [] })) });
  }

  const manifest = await readManifest();
  let query = adminClient().from("tests_bank").select("*").eq("module", "listening").order("id");
  if (mode === "id") query = query.eq("id", body.id ?? "");
  const { data: rows, error } = await query;
  if (error) throw new HttpError(500, "db", error.message);
  const rowIds = new Set((rows ?? []).map((r) => String(r.id)));

  const versions = Math.max(1, Math.min(6, Number(body.versions) || 4));
  const limit = Math.max(1, Math.min(30, Number(body.limit) || 8));

  // Every script: bundled tests, then tests_bank rows (their own script).
  const scripts: (Item & { lang?: string; cast?: Record<string, string> })[] = [];
  for (const [key, e] of Object.entries(BUNDLED)) {
    if (rowIds.has(key)) continue; // a tests_bank row: voiced below, onto its audio_url
    if (mode === "id" && body.id !== key) continue;
    scripts.push({ key, kind: "bundled", script: e.script, say: e.say ?? {}, voices: e.azure ?? {}, lang: e.lang, cast: e.cast });
  }
  const skipped: string[] = [];
  for (const row of rows ?? []) {
    const script = rowScript(row);
    if (!script) {
      skipped.push(`${row.id} "${row.title}": no script`);
      continue;
    }
    const bundled = BUNDLED[String(row.id)];
    scripts.push({ key: String(row.id), kind: "row", script, say: bundled?.say ?? {}, voices: bundled?.azure ?? {}, lang: bundled?.lang, cast: bundled?.cast });
  }
  if (mode === "id" && !scripts.length) throw new HttpError(404, "not_found", `No Listening test with id ${body.id}.`);

  // Each script x each version, minus what already exists when mode is "missing".
  const jobs: Job[] = [];
  for (const it of scripts) {
    const fp = fingerprint(it.script);
    const speakers = [...new Set(turns(it.script).map((t) => t.speaker))];
    const base = baseAccent(it.lang, Object.values(it.voices).flat());
    const row = it.kind === "row" ? (rows ?? []).find((r) => String(r.id) === it.key) : null;
    for (let v = 0; v < versions; v++) {
      if (mode === "missing") {
        const have = v === 0 ? (row ? String(row.audio_url ?? "").includes(`-${fp}.mp3`) : manifest[it.key]?.fingerprint === fp) : manifest[`${it.key}~${v}`]?.fingerprint === fp;
        if (have) continue;
      }
      if (v === 0) jobs.push({ ...it, version: 0, accent: base.label });
      else {
        const { accent, voices } = versionVoices(it.key, speakers, it.cast, base, v);
        jobs.push({ ...it, voices, version: v, accent: accent.label });
      }
    }
  }

  // Both modes walk with offset. In "missing", made recordings drop out of the list, so the next
  // call starts after only the ones that failed (offset + failed), and a failing script can't block the rest.
  const offset = Math.max(0, Math.floor(Number(body.offset) || 0));
  const batch = jobs.slice(offset, offset + limit);
  const done: unknown[] = [];
  const failed: string[] = [];
  for (const job of batch) {
    try {
      const { mp3, voices, notes } = await synthesize(job);
      const seconds = Math.round(((mp3.length * 8) / BITRATE) * 10) / 10;
      const fp = fingerprint(job.script);
      const tag = job.version ? `-v${job.version}` : "";
      if (job.kind === "row" && job.version === 0) {
        const url = await upload(`${job.key}-az${stamp()}-${fp}.mp3`, mp3, "audio/mpeg", "31536000");
        const { error: e } = await adminClient().from("tests_bank").update({ audio_url: url }).eq("id", job.key);
        if (e) throw new Error(`audio_url not saved: ${e.message}`);
        done.push({ key: job.key, version: 0, accent: job.accent, url, voices, seconds, notes });
      } else {
        const folder = job.kind === "bundled" ? "bundled" : "versions";
        const file = `${folder}/${job.key}${tag}-az${stamp()}-${fp}.mp3`;
        const url = await upload(file, mp3, "audio/mpeg", "31536000");
        const mkey = job.version ? `${job.key}~${job.version}` : job.key;
        manifest[mkey] = { file, url, fingerprint: fp, voices, seconds, updated: new Date().toISOString(), accent: job.accent };
        done.push({ key: mkey, accent: job.accent, url, voices, seconds, notes });
      }
    } catch (e) {
      if (e instanceof HttpError && e.code === "azure_auth") throw e;
      failed.push(`${job.key} v${job.version}: ${(e as Error).message}`);
    }
  }
  await upload("bundled/manifest.json", new TextEncoder().encode(JSON.stringify(manifest, null, 2)), "application/json", "60");
  const chars = batch.reduce((n, j) => n + j.script.length, 0);
  // remaining = not yet tried in this pass. Failed ones are listed; call "missing" again from offset 0 to retry them.
  const remaining = Math.max(0, jobs.length - offset - batch.length);
  const next_offset = mode === "missing" ? offset + failed.length : offset + batch.length;
  return json({ made: done.length, remaining, next_offset, azure_chars_used: chars, done, failed, skipped });
});
