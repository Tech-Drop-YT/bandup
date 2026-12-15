// Pure helpers for listening-audio (no network), so they can be tested on their own.

export type Item = { key: string; kind: "bundled" | "row"; script: string; say: Record<string, string>; voices: Record<string, string[]> };

const LABEL = /^\s*([A-Z][A-Za-z.' ]{0,24}|Speaker [A-Z0-9]|Man|Woman|Narrator)\s*:\s*/;

/** Same as the app (src/content/listening/audio.ts): FNV-1a of the script's words. */
export function fingerprint(script: string): string {
  const s = script.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export function turns(script: string): { speaker: string; text: string }[] {
  let speaker = "narrator";
  return script
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(LABEL);
      if (m) {
        speaker = m[1].trim().toLowerCase();
        line = line.slice(m[0].length);
      }
      return { speaker, text: line };
    });
}

function applySay(text: string, say: Record<string, string>): string {
  for (const [k, v] of Object.entries(say)) text = text.replace(new RegExp(`(?<!\\w)${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\w)`, "g"), v);
  return text;
}

/**
 * SSML for one attempt. HD ("Dragon HD") voices sound the most human and pick their own
 * emotion from the text, so they get plain text; standard neural voices get a slightly slower
 * pace and natural gaps between sentences. Each speaker turn ends with a short breath.
 */
export function ssml(item: Item, pick: (speaker: string) => string, rng: () => number): string {
  const parts = turns(item.script).map((t, i, all) => {
    const voice = pick(t.speaker);
    const hd = voice.includes("DragonHD");
    const text = esc(applySay(t.text, item.say));
    const gap = i === all.length - 1 ? 0 : Math.round(all[i + 1].speaker === t.speaker ? 550 + rng() * 200 : 320 + rng() * 180);
    const body = hd ? text : `<mstts:silence type="Sentenceboundary" value="${Math.round(300 + rng() * 120)}ms"/><prosody rate="-6%">${text}</prosody>`;
    return `<voice name="${voice}">${body}${gap ? `<break time="${gap}ms"/>` : ""}</voice>`;
  });
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="en-US">${parts.join("")}</speak>`;
}

export function seeded(key: string): () => number {
  let x = parseInt(fingerprint(key), 16) || 1;
  return () => ((x = (Math.imul(x ^ (x >>> 15), 2246822507) + 0x6d2b79f5) >>> 0) % 10000) / 10000;
}


// ---------------------------------------------------------------------------
// Accent versions: every script is also voiced in other English accents, as in the real
// IELTS test (British, Australian, North American, Irish, New Zealand). The app plays the next
// version on each attempt, so a retake never sounds the same.
// ---------------------------------------------------------------------------

export type Gender = "f" | "m";
export type Accent = { code: string; label: string; f: string[]; m: string[] };

export const ACCENTS: Accent[] = [
  { code: "GB", label: "British", f: ["en-GB-SoniaNeural", "en-GB-LibbyNeural", "en-GB-AdaMultilingualNeural"], m: ["en-GB-RyanNeural", "en-GB-ThomasNeural", "en-GB-OllieMultilingualNeural"] },
  { code: "AU", label: "Australian", f: ["en-AU-NatashaNeural", "en-AU-AnnetteNeural"], m: ["en-AU-WilliamNeural", "en-AU-DuncanNeural"] },
  { code: "US", label: "American", f: ["en-US-AvaMultilingualNeural", "en-US-EmmaMultilingualNeural", "en-US-JennyNeural"], m: ["en-US-AndrewMultilingualNeural", "en-US-BrianMultilingualNeural", "en-US-GuyNeural"] },
  { code: "IE", label: "Irish", f: ["en-IE-EmilyNeural"], m: ["en-IE-ConnorNeural"] },
  { code: "CA", label: "Canadian", f: ["en-CA-ClaraNeural"], m: ["en-CA-LiamNeural"] },
  { code: "NZ", label: "New Zealand", f: ["en-NZ-MollyNeural"], m: ["en-NZ-MitchellNeural"] },
];
/** Safe voices every Azure region has: the last try for any speaker. */
const SAFE: Record<Gender, string> = { f: "en-GB-SoniaNeural", m: "en-GB-RyanNeural" };

/** Accent of a script's first version, from its "lang" ("en-gb" -> British). */
export function baseAccent(lang: string | undefined, voices: string[] = []): Accent {
  const code = (lang?.split("-")[1] ?? voices[0]?.split("-")[1] ?? "GB").toUpperCase();
  return ACCENTS.find((a) => a.code === code) ?? ACCENTS[0];
}

const FEMALE = /^(woman|girl|mother|mum|mom|she|lucy|kate|helen|clara|lena|priya|emma|sarah|anna|maria|sophie|julia|laura|emily|grace|olivia|amy|jane|mary|lisa|rachel|hannah|zara|aisha|fatima|receptionist|coordinator|librarian|tutor)$/;
const MALE = /^(man|boy|father|dad|he|sam|omar|daniel|marco|jack|tom|james|john|david|peter|paul|mark|ahmed|ali|ben|chris|mike|michael|robert|steve|adam|lecturer|professor|guide|agent)$/;

/** Speaker -> gender: the script's "cast" first, else a guess from the label, else alternating. */
export function genders(speakers: string[], cast: Record<string, string> = {}): Record<string, Gender> {
  const out: Record<string, Gender> = {};
  speakers.forEach((s, i) => {
    const c = cast[s];
    out[s] = c === "f" || c === "m" ? c : FEMALE.test(s) ? "f" : MALE.test(s) ? "m" : i % 2 === 0 ? "f" : "m";
  });
  return out;
}

/** Version v (1, 2, ...) of a script: its accent (never the first version's) and a voice list per speaker. */
export function versionVoices(key: string, speakers: string[], cast: Record<string, string> | undefined, base: Accent, v: number): { accent: Accent; voices: Record<string, string[]> } {
  const others = ACCENTS.filter((a) => a.code !== base.code);
  const shift = parseInt(fingerprint(key), 16) % others.length;
  const accent = others[(shift + v - 1) % others.length];
  const g = genders(speakers, cast);
  const used: Record<Gender, number> = { f: 0, m: 0 };
  const voices: Record<string, string[]> = {};
  for (const s of speakers) {
    const gender = g[s];
    const k = used[gender]++;
    // Two speakers of the same gender: the second gets the accent's next voice (or the next accent's).
    const pool = accent[gender];
    const first = k < pool.length ? pool[k] : others[(shift + v + k) % others.length][gender][0];
    voices[s] = [...new Set([first, SAFE[gender]])];
  }
  return { accent, voices };
}
