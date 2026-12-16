/**
 * Prints the reminder chain Kilo would schedule for a few sample students, and checks the
 * copy: every message fills, titles fit on one line, ids are unique.
 *   npx tsx scripts/reminders/preview.ts
 */
import bank from "../../supabase/functions/_shared/reminderMessages.json";
import { fillMessage, planReminders, type ReminderMessage } from "../../src/lib/reminderPlan";

const now = new Date(2026, 11, 15, 10, 30);
const iso = (d: number) => {
  const x = new Date(now);
  x.setDate(x.getDate() + d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
let seed = 7;
const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const cases = {
  "Studied yesterday, 12-day streak, 6 mistakes, exam in 18 days": { lastStudyDay: iso(-1), streak: 12, pendingDrills: 6, examDate: iso(18) },
  "Studied today already": { lastStudyDay: iso(0), streak: 4, pendingDrills: 0, examDate: iso(60) },
  "Brand new, never studied, no name": { lastStudyDay: null, streak: 0, pendingDrills: 0, examDate: iso(60), name: null },
};
for (const [label, c] of Object.entries(cases)) {
  console.log(`\n=== ${label}`);
  const plan = planReminders({ now, hour: 19, minute: 0, targetBand: 7, recent: [], random, name: "Ayesha", ...c });
  for (const r of plan) console.log(`${r.at.toDateString().slice(0, 10)} ${r.at.toTimeString().slice(0, 5)}  [${r.category}] ${r.title} | ${r.body}`);
}

let problems = 0;
const ids = new Set<string>();
const full = { name: "Muhammad", band: 7.5, streak: 120, drills: 14, away: 14, exam_days: 21 };
for (const [cat, list] of Object.entries(bank as Record<string, ReminderMessage[] | string>)) {
  if (typeof list === "string") continue;
  for (const m of list) {
    if (ids.has(m.id)) (problems++, console.log("duplicate id", m.id));
    ids.add(m.id);
    const f = fillMessage(m, full);
    if (!f) (problems++, console.log("unknown placeholder", cat, m.id));
    else if (f.title.length > 40) (problems++, console.log(`title too long (${f.title.length})`, m.id, f.title));
    else if (f.body.length > 120) (problems++, console.log(`body too long (${f.body.length})`, m.id));
  }
  const plain = list.filter((m) => fillMessage(m, {}) != null).length;
  if (plain === 0) (problems++, console.log("no message without placeholders in", cat));
}
console.log(`\n${ids.size} messages, ${problems} problems`);
process.exit(problems ? 1 : 0);
