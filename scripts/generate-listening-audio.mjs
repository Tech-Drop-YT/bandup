#!/usr/bin/env node
/**
 * Makes human-sounding MP3s for Listening tests in public.tests_bank with ElevenLabs,
 * uploads them to the public "listening-audio" bucket and sets tests_bank.audio_url.
 *
 * Runs on your computer only. The keys never go into the app.
 *
 *   SUPABASE_URL=https://<ref>.supabase.co \
 *   SUPABASE_SERVICE_ROLE_KEY=... \
 *   ELEVENLABS_API_KEY=... \
 *   node scripts/generate-listening-audio.mjs --missing        # every Listening test without audio
 *   node scripts/generate-listening-audio.mjs --id <uuid>      # one test (replaces its audio)
 *   add --dry-run to only print what would be generated.
 *
 * Optional env: ELEVENLABS_VOICE_A / ELEVENLABS_VOICE_B (voice ids for speaker 1 and 2),
 * ELEVENLABS_MODEL (default eleven_multilingual_v2).
 *
 * Script source: content_json.transcript | script | audio_script | audio_transcript | tapescript,
 * else passage_or_prompt (the same order the app uses). Lines starting "Name:" are speaker turns;
 * the 1st, 3rd... speaker get voice A, the 2nd, 4th... voice B. Needs Node 18+ (built-in fetch).
 */

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const valueOf = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

const SUPABASE_URL = (process.env.SUPABASE_URL ?? "").replace(/\/$/, "");
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const ELEVEN_KEY = process.env.ELEVENLABS_API_KEY ?? "";
// Defaults are ElevenLabs premade voices; swap in any voice ids from your ElevenLabs library.
const VOICE_A = process.env.ELEVENLABS_VOICE_A ?? "JBFqnCBsd6RMkjVDRZzb"; // "George", British male
const VOICE_B = process.env.ELEVENLABS_VOICE_B ?? "XB0fDUnXU5powFXDhCwa"; // "Charlotte", female
const MODEL = process.env.ELEVENLABS_MODEL ?? "eleven_multilingual_v2";
const BUCKET = "listening-audio";
const DRY = flag("--dry-run");
const ONE = valueOf("--id");

function die(msg) {
  console.error(`✖ ${msg}`);
  process.exit(1);
}

if (!SUPABASE_URL || !SERVICE_KEY) die("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
if (!ELEVEN_KEY && !DRY) die("Set ELEVENLABS_API_KEY (or use --dry-run).");
if (!ONE && !flag("--missing")) die("Pass --missing or --id <tests_bank id>.");

const sbHeaders = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` };

const SCRIPT_KEYS = ["transcript", "script", "audio_script", "audio_transcript", "tapescript"];
function scriptOf(row) {
  const c = row.content_json && typeof row.content_json === "object" ? row.content_json : {};
  for (const k of SCRIPT_KEYS) {
    const v = c[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (Array.isArray(v) && v.length) {
      return v
        .map((t) => (t && typeof t === "object" ? (t.speaker ? `${t.speaker}: ${t.text ?? t.line ?? ""}` : `${t.text ?? t.line ?? ""}`) : String(t)))
        .join("\n");
    }
  }
  return (row.passage_or_prompt ?? "").trim();
}

const LABEL = /^\s*([A-Z][A-Za-z.' ]{0,24}|Speaker [A-Z0-9]|Man|Woman|Narrator)\s*:\s*/;
/** [{ voice, text }] turns, merging consecutive lines by the same speaker. */
function turnsOf(script) {
  const speakers = [];
  const turns = [];
  let current = 0;
  for (const line of script.split(/\n+/).map((l) => l.trim()).filter(Boolean)) {
    let text = line;
    const m = line.match(LABEL);
    if (m) {
      const name = m[1].trim().toLowerCase();
      let i = speakers.indexOf(name);
      if (i < 0) i = speakers.push(name) - 1;
      current = i % 2;
      text = line.slice(m[0].length);
    }
    const last = turns[turns.length - 1];
    if (last && last.speaker === current) last.text += ` ${text}`;
    else turns.push({ speaker: current, text });
  }
  return turns.map((t) => ({ ...t, voice: t.speaker === 1 ? VOICE_B : VOICE_A }));
}

async function rows() {
  const q = new URLSearchParams({ select: "id,title,module,passage_or_prompt,content_json,audio_url", module: "eq.listening" });
  if (ONE) q.set("id", `eq.${ONE}`);
  const res = await fetch(`${SUPABASE_URL}/rest/v1/tests_bank?${q}`, { headers: sbHeaders });
  if (!res.ok) die(`Reading tests_bank failed: HTTP ${res.status} ${await res.text()}`);
  const list = await res.json();
  return ONE ? list : list.filter((r) => !r.audio_url);
}

async function tts(turn, prev, next) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${turn.voice}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": ELEVEN_KEY, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({
      text: turn.text,
      model_id: MODEL,
      // Neighbouring lines help the voice keep natural intonation across turns.
      previous_text: prev?.text,
      next_text: next?.text,
      voice_settings: { stability: 0.45, similarity_boost: 0.8, style: 0.25, use_speaker_boost: true },
    }),
  });
  if (!res.ok) throw new Error(`ElevenLabs HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return Buffer.from(await res.arrayBuffer());
}

async function upload(id, mp3) {
  const path = `${id}.mp3`;
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, {
    method: "POST",
    headers: { ...sbHeaders, "Content-Type": "audio/mpeg", "x-upsert": "true", "Cache-Control": "max-age=31536000" },
    body: mp3,
  });
  if (!res.ok) throw new Error(`Upload failed: HTTP ${res.status} ${await res.text()}`);
  // Cache-buster so phones don't keep an older version of the file.
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}?v=${Date.now()}`;
}

async function saveUrl(id, url) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/tests_bank?id=eq.${id}`, {
    method: "PATCH",
    headers: { ...sbHeaders, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ audio_url: url }),
  });
  if (!res.ok) throw new Error(`Saving audio_url failed: HTTP ${res.status} ${await res.text()}`);
}

const list = await rows();
console.log(`${list.length} Listening test(s) to generate.`);
let ok = 0;
for (const row of list) {
  const script = scriptOf(row);
  if (!script) {
    console.error(`✖ ${row.id} "${row.title}": no script in content_json or passage_or_prompt, skipped`);
    continue;
  }
  const turns = turnsOf(script);
  console.log(`• ${row.id} "${row.title}": ${turns.length} turn(s), ${script.split(/\s+/).length} words`);
  if (DRY) continue;
  try {
    const parts = [];
    for (let i = 0; i < turns.length; i++) parts.push(await tts(turns[i], turns[i - 1], turns[i + 1]));
    // MP3 frames from the same output format can be joined end to end.
    const url = await upload(row.id, Buffer.concat(parts));
    await saveUrl(row.id, url);
    console.log(`  ✓ ${url}`);
    ok++;
  } catch (error) {
    console.error(`  ✖ ${error.message}`);
  }
}
console.log(DRY ? "Dry run: nothing generated." : `Done: ${ok}/${list.length} uploaded.`);
