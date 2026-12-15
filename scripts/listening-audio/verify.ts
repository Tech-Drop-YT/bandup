/**
 * Checks every bundled Listening test: its recording is up to date with its script, and every
 * answer is actually said in that script (so the questions match what the student hears).
 *   npx tsx scripts/listening-audio/verify.ts
 */
/* eslint-disable @typescript-eslint/no-require-imports */
// Node can't load .mp3 modules; the app's bundler can. Stub them for this check.
(require as unknown as { extensions: Record<string, (m: { exports: unknown }) => void> }).extensions[".mp3"] = (m) => {
  m.exports = 1;
};
const data = require("../../src/content/listening/scripts.json");
const manifest = require("../../assets/audio/listening/manifest.json");
const { SAMPLE_FULL_TESTS } = require("../../src/content/practiceTests");
const { LISTENING, LISTENING_SETS, READING_SETS, WRITING_SETS, SPEAKING_SETS } = require("../../src/content/diagnostic");
const { bundledListeningAudio } = require("../../src/content/listening/audio");

const words = (s: string) => ` ${s.toLowerCase().replace(/-/g, " ").replace(/[^a-z0-9£]+/g, " ").trim()} `;
/** An answer counts as said when it, or one of its accepted spellings, appears word for word. */
const said = (script: string, answers: string[]) => answers.some((a) => a && words(script).includes(words(a)));

// Questions of the tests_bank row whose script ships here (questions_json as in the live table).
const LIBRARY_TOUR = {
  id: "6209d6f7-f8e6-4a7a-b5ff-a41a76c7c7d3",
  questions: [
    { q: "On which day does the library stay open until midnight?", answer: "Thursday" },
    { q: "Students can book a private study pod for a maximum of _____ hours per day.", answer: "three" },
  ],
};

let failed = 0;
const fail = (msg: string) => {
  failed++;
  console.error("✖", msg);
};

for (const [id, entry] of Object.entries<any>(data.tests)) {
  if (!entry.file) continue; // Azure-only (no bundled Kokoro MP3)
  if (!manifest[id]) fail(`${id}: no recording (run generate.py bundle)`);
  if (bundledListeningAudio(id, entry.script) == null) fail(`${id}: no bundled file in audio.ts`);
}

for (const t of SAMPLE_FULL_TESTS.filter((t: any) => t.module === "listening")) {
  if (t.transcript !== data.tests[t.id]?.script) fail(`${t.id}: transcript is not the recorded script`);
  const missing = t.questions.filter((q: any) => !said(t.transcript, [q.answer, ...(q.accepted ?? [])])).map((q: any) => `${q.id} ${q.answer}`);
  if (missing.length) fail(`${t.id}: answers not said in the recording: ${missing.join(", ")}`);
  else console.log(`✓ ${t.id}: ${t.questions.length} answers all said in the recording`);
}

// Quick Band Check: every question's evidence is said word for word in its set's script.
for (const set of LISTENING_SETS) {
  if (set.transcript !== data.tests[set.id]?.script) fail(`${set.id}: transcript is not the script in scripts.json`);
  set.questions.forEach((q: any, i: number) => {
    if (!said(set.transcript, [q.evidence])) fail(`${set.id} Q${i + 1}: evidence "${q.evidence}" not said`);
    if (!q.options[q.answer]) fail(`${set.id} Q${i + 1}: answer index out of range`);
  });
  console.log(`✓ ${set.id}: ${set.questions.length} answers checked`);
}
if (LISTENING.audio == null) fail("diagnostic: the first set has no bundled (offline) audio");
const ids = [...LISTENING_SETS, ...READING_SETS, ...WRITING_SETS, ...SPEAKING_SETS].map((s: any) => s.id);
if (new Set(ids).size !== ids.length) fail("Quick Band Check: duplicate set ids");
for (const set of READING_SETS) {
  const answers = new Set(set.questions.map((q: any) => q.answer));
  if (answers.size < 3) fail(`${set.id}: uses only ${[...answers].join("/")} (mix True, False and Not given)`);
}
console.log(`✓ Quick Band Check pools: ${LISTENING_SETS.length} Listening, ${READING_SETS.length} Reading, ${WRITING_SETS.length} Writing, ${SPEAKING_SETS.length} Speaking`);

for (const q of LIBRARY_TOUR.questions) if (!said(data.tests[LIBRARY_TOUR.id].script, [q.answer])) fail(`library tour: "${q.answer}" not said`);
console.log(`✓ ${LIBRARY_TOUR.id}: ${LIBRARY_TOUR.questions.length} answers said in the recording`);

// The Edge Function voices its own copy of the scripts: it must be identical to the app's.
const fnScripts = require("../../supabase/functions/listening-audio/scripts.json");
if (JSON.stringify(fnScripts) !== JSON.stringify(data)) fail("supabase/functions/listening-audio/scripts.json differs from src/content/listening/scripts.json (copy it over)");
const { listeningFingerprint } = require("../../src/content/listening/audio");
const { fingerprint } = require("../../supabase/functions/listening-audio/ssml.ts");
for (const [id, entry] of Object.entries<any>(data.tests))
  if (listeningFingerprint(entry.script) !== fingerprint(entry.script)) fail(`${id}: app and Edge Function fingerprints differ`);
console.log("✓ Edge Function scripts and fingerprints match the app");

if (failed) process.exit(1);
console.log("All bundled Listening tests match their recordings.");
