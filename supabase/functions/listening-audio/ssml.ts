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

