/**
 * Quick Band Check content. Each skill has a pool of sets, and every attempt gets a set the
 * student hasn't seen (src/lib/freshContent.ts), so retaking the check, or a new account on
 * the same phone, doesn't meet the same questions again. Answer keys live here so the local
 * evaluator and a future Supabase Edge Function share one source of truth.
 *
 * Listening scripts live in src/content/listening/scripts.json. The listening-audio Edge Function
 * voices them in several accents from its own copy (supabase/functions/listening-audio/scripts.json),
 * which verify.ts checks is identical.
 */

import { bundledListeningAudio, listeningScriptFor, listeningSecondsFor } from "@/content/listening/audio";
import scriptsData from "@/content/listening/scripts.json";

const fmtLength = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export type ChoiceQuestion = {
  prompt: string;
  options: string[];
  /** Index into `options`. */
  answer: number;
  /** Words from the script that give the answer (checked by scripts/listening-audio/verify.ts). */
  evidence: string;
};

export type ListeningSet = {
  id: string;
  title: string;
  subtitle: string;
  durationLabel: string;
  /** Bundled (offline) recording, only for the first set. Others use the Azure recordings. */
  audio: number | null;
  transcript: string;
  questions: ChoiceQuestion[];
};

export const TFNG_OPTIONS = ["True", "False", "Not given"] as const;
export type TfngAnswer = (typeof TFNG_OPTIONS)[number];

export type ReadingSet = {
  id: string;
  title: string;
  excerptLines: number;
  passage: string[];
  questions: { statement: string; answer: TfngAnswer }[];
};

export type WritingSet = { id: string; prompt: string; targetWords: number };
export type SpeakingSet = { id: string; prompt: string; cues: string[]; maxSeconds: number; minSeconds: number };

/** Spoken length: the generator's manifest when there is one, else ~2.5 words a second. */
function secondsFor(id: string, script: string): number {
  return listeningSecondsFor(id) ?? Math.round(script.split(/\s+/).length / 2.5 + 4);
}

function listening(id: string, questions: ChoiceQuestion[]): ListeningSet {
  const transcript = listeningScriptFor(id);
  if (!transcript) throw new Error(`Quick Band Check: no script for ${id} in scripts.json`);
  const title = (scriptsData.tests as Record<string, { title?: string }>)[id]?.title ?? "a talk";
  return {
    id,
    title: id === "diagnostic-library" ? "Listen to a library tour" : `Listen: ${title.charAt(0).toLowerCase()}${title.slice(1)}`,
    subtitle: "Tap to play · no pause, no replay",
    durationLabel: fmtLength(secondsFor(id, transcript)),
    audio: bundledListeningAudio(id),
    transcript,
    questions,
  };
}

const q = (prompt: string, options: string[], answer: number, evidence: string): ChoiceQuestion => ({ prompt, options, answer, evidence });

export const LISTENING_SETS: ListeningSet[] = [
  listening("diagnostic-library", [
    q("Where are the study desks and laptops?", ["In the North Wing", "On the second floor", "Next to the help desk"], 1, "second floor"),
    q("What is on the ground floor?", ["The rare books collection", "The quiet zone", "The help desk and newspaper lounge"], 2, "help desk and the newspaper lounge"),
    q("When does the rare books collection open?", ["At 8 am", "At 10 am", "At noon"], 1, "opens at ten"),
    q("How many books can students borrow at a time?", ["Four", "Six", "Eight"], 2, "up to eight books"),
    q("Which facility is closed on Sundays?", ["The café", "The help desk", "The quiet zone"], 0, "café is closed on Sundays"),
  ]),
  listening("diag-gym", [
    q("Which plan does Sam choose?", ["Standard", "Off-peak", "Student"], 1, "off-peak suits me"),
    q("How much is the off-peak plan each month?", ["£15", "£22", "£30"], 1, "off-peak plan is twenty-two pounds"),
    q("How much is the joining fee this month?", ["Nothing", "£15", "£22"], 0, "this month it's free"),
    q("Which activity costs extra?", ["Yoga", "Spinning", "Swimming lessons"], 2, "swimming lessons cost extra"),
    q("When is Sam's induction?", ["Tuesday at ten", "Thursday at eleven", "Thursday at four"], 1, "Thursday at eleven"),
  ]),
  listening("diag-ferry", [
    q("How long will the crossing take today?", ["About 40 minutes", "About 50 minutes", "About an hour"], 1, "about fifty minutes"),
    q("Why is the trip longer than usual?", ["Engine repairs", "Strong winds", "Extra passengers"], 1, "because of strong winds"),
    q("Until when are hot breakfasts served?", ["9:00", "9:30", "10:00"], 1, "until half past nine"),
    q("Where should cyclists collect their bicycles?", ["The main entrance", "The lower car deck", "Deck two"], 1, "from the lower car deck"),
    q("When does the return ferry leave?", ["At 2 pm", "At 4 pm", "At 6 pm"], 1, "at four o'clock this afternoon"),
  ]),
  listening("diag-flat", [
    q("What is included in the rent?", ["Electricity", "Water", "Internet"], 1, "includes water"),
    q("What would Priya need to bring?", ["A sofa", "A bed", "A desk"], 2, "your own desk"),
    q("How long is the walk to the station?", ["10 minutes", "12 minutes", "20 minutes"], 1, "twelve-minute walk"),
    q("How much is the deposit?", ["Two weeks' rent", "One month's rent", "Two months' rent"], 1, "deposit is one month's rent"),
    q("When is the flat available?", ["1 May", "1 June", "1 July"], 1, "first of June"),
  ]),
  listening("diag-volunteer", [
    q("Where do volunteers sign in?", ["At the main stage", "At the blue tent", "At the town hall"], 1, "sign in at the blue tent"),
    q("Volunteers must sign in before…", ["8:00", "8:30", "9:30"], 1, "before eight thirty"),
    q("What colour T-shirt will volunteers wear?", ["Blue", "Green", "White"], 1, "green T-shirt"),
    q("How many people are needed for recycling duty?", ["Four", "Six", "Eight"], 1, "six people are needed for recycling"),
    q("Where do the cooking demonstrations go if it rains?", ["The volunteers' area", "The town hall", "A tent by the gate"], 1, "indoors to the town hall"),
  ]),
  listening("diag-bees", [
    q("How much of our food depends on pollinating insects?", ["About a quarter", "About a third", "About half"], 1, "one third of the food"),
    q("What can bumblebees do that honeybees cannot?", ["Fly in cold, cloudy weather", "Make more honey", "Fly longer distances"], 0, "fly in cold and cloudy weather"),
    q("What is the biggest threat to bees?", ["Pesticides", "Loss of wildflower habitats", "Cold winters"], 1, "biggest threat to bees is the loss of wildflower habitats"),
    q("Where do some farmers plant wildflowers?", ["Along the edges of fields", "Around their homes", "Inside greenhouses"], 0, "along the edges of their fields"),
    q("By how much did the strips increase crop yields?", ["About 3%", "About 7%", "About 17%"], 1, "around seven percent"),
  ]),
  listening("diag-tutor", [
    q("Why is Omar worried?", ["He lost his notes", "He has been ill", "He has a part-time job"], 1, "been ill this week"),
    q("What is Omar's new deadline?", ["Friday", "Monday", "Wednesday"], 2, "until next Wednesday"),
    q("How long should the essay be?", ["2,000 words", "2,500 words", "5,000 words"], 1, "two thousand five hundred"),
    q("How should Omar hand in the essay?", ["As a paper copy", "By email", "Through the student portal"], 2, "upload it to the student portal"),
    q("How many journal articles should he use at least?", ["Three", "Five", "Ten"], 1, "at least five journal articles"),
  ]),
  listening("diag-radio", [
    q("When is the city marathon?", ["Saturday morning", "Sunday morning", "Sunday afternoon"], 1, "on Sunday morning"),
    q("Which road should drivers use?", ["The High Street", "The ring road", "River Road"], 1, "use the ring road"),
    q("How many stalls will the market have?", ["More than 18", "More than 80", "More than 800"], 1, "more than eighty stalls"),
    q("How much does parking at the market cost?", ["Nothing", "$5 a day", "$12 a day"], 1, "parking costs five dollars"),
    q("Who gets into the museum free this weekend?", ["Children under ten", "Students", "Over-sixties"], 0, "children under ten get in free"),
  ]),
];

export const READING_SETS: ReadingSet[] = [
  {
    id: "reading-vertical-farming",
    title: "Urban Vertical Farming & Water Efficiency",
    excerptLines: 7,
    passage: [
      "As cities grow, most leafy vegetables travel hundreds of kilometres to reach them. Vertical farms in converted warehouses grow food inside city neighbourhoods on stacked trays. Closed-loop misting systems recycle water and use up to 95 percent less fresh water than traditional open-field agriculture.",
      "Because the crops grow indoors under LED lighting, harvests are no longer tied to the seasons. A single facility can produce lettuce, basil and microgreens every month of the year, and growers report yields per square metre many times higher than conventional farms.",
      "The model is not without critics. Lighting and climate control consume large amounts of electricity, and unless that power comes from renewable sources, the carbon savings from shorter delivery routes can disappear. Start-up costs are also high, which is why most vertical farms focus on fast-growing, high-value greens rather than staple crops such as wheat or rice.",
      "Some city governments now offer tax incentives to operators who build farms on unused rooftops or in empty retail spaces, hoping to bring fresh produce closer to residents.",
    ],
    questions: [
      { statement: "Vertical farms use more fresh water than traditional open-field agriculture.", answer: "False" },
      { statement: "Vertical farms can harvest crops all year round.", answer: "True" },
      { statement: "Most vertical farms grow staple crops such as wheat and rice.", answer: "False" },
      { statement: "Vertical farming is the cheapest way to grow vegetables.", answer: "Not given" },
      { statement: "Some city governments give tax incentives to vertical farm operators.", answer: "True" },
    ],
  },
  {
    id: "reading-sleep-memory",
    title: "Why Sleep Helps Us Remember",
    excerptLines: 7,
    passage: [
      "Scientists have long suspected that sleep helps us remember what we learn. Recent studies support this idea: students who slept for eight hours after studying recalled around 20 percent more information the next day than those who stayed awake.",
      "Researchers believe the brain replays new memories during deep sleep, moving them from short-term to long-term storage. Short daytime naps of about twenty minutes also appear to help, although they are less effective than a full night's sleep.",
      "Screens are a common problem. The blue light from phones can delay the release of melatonin, the hormone that makes us feel sleepy, by up to an hour. Many sleep experts therefore recommend switching devices off thirty minutes before bed.",
      "Not every finding is clear. Scientists still disagree about whether older adults need less sleep than young people, or whether they simply find it harder to sleep.",
    ],
    questions: [
      { statement: "Students who slept after studying remembered about 20 percent more the next day.", answer: "True" },
      { statement: "Short naps are more effective than a full night's sleep.", answer: "False" },
      { statement: "Blue light from phones can delay the release of melatonin.", answer: "True" },
      { statement: "Most teenagers use their phones in bed.", answer: "Not given" },
      { statement: "Scientists agree that older adults need less sleep than young people.", answer: "False" },
    ],
  },
  {
    id: "reading-coral-reefs",
    title: "Growing Coral Reefs Back",
    excerptLines: 7,
    passage: [
      "Coral reefs cover less than one percent of the ocean floor, yet they support about a quarter of all marine species. Rising sea temperatures cause corals to lose the algae that feed them, a process known as bleaching.",
      "To help reefs recover, scientists grow small pieces of coral in underwater nurseries. After six to twelve months, the fragments are attached to damaged reefs, where many of them continue to grow.",
      "Some teams are also breeding corals that can survive warmer water. Early results are promising, but researchers warn that restoration alone cannot save reefs unless global carbon emissions fall.",
      "Restoration projects are expensive and slow. A single hectare of reef can cost hundreds of thousands of dollars to rebuild, which is why many projects depend on volunteers and tourism.",
    ],
    questions: [
      { statement: "Coral reefs support about a quarter of all marine species.", answer: "True" },
      { statement: "Coral fragments stay in nurseries for about two years before they are moved.", answer: "False" },
      { statement: "Australia runs the largest coral nursery in the world.", answer: "Not given" },
      { statement: "Researchers believe restoration alone can save coral reefs.", answer: "False" },
      { statement: "Many restoration projects rely on volunteers.", answer: "True" },
    ],
  },
  {
    id: "reading-bicycle-history",
    title: "The Bicycle's Long Road",
    excerptLines: 7,
    passage: [
      "The first bicycle, built in Germany in 1817, had no pedals. Riders pushed themselves along with their feet, and the machine was known as a 'running machine'.",
      "Pedals arrived in the 1860s, but early pedal bicycles had iron wheels and were so uncomfortable that people called them 'boneshakers'. The invention of air-filled rubber tyres in 1888 made cycling far smoother.",
      "By the 1890s, bicycles had become hugely popular, especially among women, for whom they offered a new kind of independence. Cycling clubs appeared in cities across Europe and North America.",
      "Today, many cities are building protected bike lanes to cut traffic and pollution. In Copenhagen, more people now cycle to work or school than drive.",
    ],
    questions: [
      { statement: "The first bicycle had pedals.", answer: "False" },
      { statement: "Air-filled tyres made cycling smoother.", answer: "True" },
      { statement: "The first cycling club was founded in London.", answer: "Not given" },
      { statement: "In the 1890s, bicycles gave many women more independence.", answer: "True" },
      { statement: "In Copenhagen, more people drive to work than cycle.", answer: "False" },
    ],
  },
  {
    id: "reading-hybrid-work",
    title: "Working From Anywhere",
    excerptLines: 7,
    passage: [
      "Since 2020, millions of office workers have started working from home for at least part of the week. Surveys suggest most employees prefer a mix of home and office days, known as hybrid work.",
      "Supporters say remote work saves time and money spent on commuting. One study found that the average hybrid worker saved about seventy minutes a day.",
      "However, managers worry about teamwork. New employees in particular may learn more slowly when they cannot watch experienced colleagues at work.",
      "City centres have also changed. With fewer commuters, some cafés and shops near office districts have closed, while businesses in residential suburbs have gained customers.",
    ],
    questions: [
      { statement: "Most employees would rather work only from the office.", answer: "False" },
      { statement: "The average hybrid worker saves about seventy minutes a day.", answer: "True" },
      { statement: "Remote workers earn higher salaries than office workers.", answer: "Not given" },
      { statement: "New employees may learn more slowly when they work remotely.", answer: "True" },
      { statement: "Shops in residential suburbs have lost customers.", answer: "False" },
    ],
  },
  {
    id: "reading-desert-solar",
    title: "Solar Power in the Desert",
    excerptLines: 7,
    passage: [
      "Deserts receive more sunlight than almost anywhere else on Earth, which makes them attractive places for large solar farms. Morocco's Noor complex, one of the biggest in the world, can supply electricity to over a million people.",
      "But deserts bring problems too. Sand and dust settle on the panels and can reduce their output by up to 30 percent if they are not cleaned. Washing them uses large amounts of water, which is scarce in dry regions.",
      "Engineers are now testing robots that clean panels with soft brushes instead of water. Some plants also store heat in molten salt, so they can keep producing power after sunset.",
      "Transporting electricity over long distances remains costly, and experts say new power lines will be needed before desert solar can supply distant cities.",
    ],
    questions: [
      { statement: "The Noor complex can supply electricity to more than a million people.", answer: "True" },
      { statement: "Dust has little effect on the output of solar panels.", answer: "False" },
      { statement: "Panel-cleaning robots were invented in Morocco.", answer: "Not given" },
      { statement: "Some solar plants can produce power after the sun sets.", answer: "True" },
      { statement: "Sending desert electricity to distant cities is cheap.", answer: "False" },
    ],
  },
];

const writing = (id: string, prompt: string): WritingSet => ({ id, prompt, targetWords: 100 });

export const WRITING_SETS: WritingSet[] = [
  writing("writing-job-skills", "Should universities teach practical job skills instead of academic theory?"),
  writing("writing-city-town", "Is it better to live in a big city or a small town?"),
  writing("writing-homework", "Should children be given homework every day?"),
  writing("writing-social-media", "Does social media do more harm than good?"),
  writing("writing-free-transport", "Should public transport be free for everyone?"),
  writing("writing-second-language", "Is it important for everyone to learn a second language?"),
  writing("writing-four-day-week", "Should people work four days a week instead of five?"),
  writing("writing-online-courses", "Are online courses as good as learning in a classroom?"),
  writing("writing-sugar-tax", "Should governments put a tax on sugary drinks?"),
  writing("writing-tourism", "Is tourism good for local communities?"),
  writing("writing-retirement", "Should older people keep working after retirement age?"),
  writing("writing-phones-school", "Should mobile phones be banned in schools?"),
];

const speaking = (id: string, prompt: string, cues: string[]): SpeakingSet => ({ id, prompt, cues, maxSeconds: 60, minSeconds: 3 });

export const SPEAKING_SETS: SpeakingSet[] = [
  speaking("speaking-useful-skill", "Describe a skill you learned that helped you in your studies or work.", ["What the skill was.", "How you learned it.", "Why it helps you."]),
  speaking("speaking-relax-place", "Describe a place you like to visit to relax.", ["Where it is.", "How often you go there.", "Why it helps you relax."]),
  speaking("speaking-helpful-person", "Describe a person who helped you recently.", ["Who the person is.", "What they did for you.", "How you felt about it."]),
  speaking("speaking-story", "Describe a book, film or series you enjoyed.", ["What it was.", "When you read or watched it.", "Why you enjoyed it."]),
  speaking("speaking-goal", "Describe a goal you want to achieve in the next few years.", ["What the goal is.", "How you plan to reach it.", "Why it matters to you."]),
  speaking("speaking-meal", "Describe a memorable meal you had.", ["Where you ate it.", "Who you were with.", "Why you remember it."]),
  speaking("speaking-decision", "Describe a time you had to make a difficult decision.", ["What the decision was.", "What you chose.", "How you feel about it now."]),
  speaking("speaking-technology", "Describe a piece of technology you use every day.", ["What it is.", "How you use it.", "What life would be like without it."]),
  speaking("speaking-festival", "Describe a festival or celebration in your country.", ["What it is.", "How people celebrate it.", "What you like about it."]),
  speaking("speaking-future-trip", "Describe a trip you would like to take in the future.", ["Where you would go.", "Who you would go with.", "Why you want to go."]),
  speaking("speaking-hobby", "Describe a hobby you enjoy.", ["What the hobby is.", "How you started it.", "Why you enjoy it."]),
  speaking("speaking-mistake", "Describe a time you learned something from a mistake.", ["What happened.", "What you learned.", "How it changed you."]),
];

export type DiagnosticPicks = { listening: string; reading: string; writing: string; speaking: string };

const byId = <T extends { id: string }>(list: T[], id: string | undefined): T => list.find((s) => s.id === id) ?? list[0];

/** The four sets of one attempt. Unknown ids (content removed in an update) fall back to the first set. */
export function diagnosticSets(picks: Partial<DiagnosticPicks> | null | undefined) {
  return {
    listening: byId(LISTENING_SETS, picks?.listening),
    reading: byId(READING_SETS, picks?.reading),
    writing: byId(WRITING_SETS, picks?.writing),
    speaking: byId(SPEAKING_SETS, picks?.speaking),
  };
}

/** The first set of each pool, used by checks and as a fallback. */
export const LISTENING = LISTENING_SETS[0];
export const READING = READING_SETS[0];
export const WRITING = WRITING_SETS[0];
export const SPEAKING = SPEAKING_SETS[0];
