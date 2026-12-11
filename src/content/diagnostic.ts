/**
 * Quick Band Check content. Answer keys live here so the local evaluator and a
 * future Supabase Edge Function can share the same source of truth.
 */

export type ChoiceQuestion = {
  prompt: string;
  options: string[];
  /** Index into `options`. */
  answer: number;
};

export const LISTENING = {
  title: "Listen to a library tour",
  subtitle: "Tap to play · no pause, no replay",
  durationLabel: "1:30",
  /**
   * Bundled recording for the tour. Leave as null until the file is added to
   * assets/audio/; the stage then simulates a 10-second clip so QA never blocks.
   * Example: require("../../assets/audio/library-tour.mp3")
   */
  audio: null as number | null,
  simulatedSeconds: 10,
  transcript:
    "Welcome to the Central Library. On the ground floor you'll find the help desk and the newspaper lounge. " +
    "The study desks and laptops are on the second floor, next to the quiet zone. The North Wing holds our " +
    "rare books collection, which opens at ten every morning. Students can borrow up to eight books at a time, " +
    "and laptops must be returned within four hours. The café is closed on Sundays, but vending machines " +
    "are available on every floor.",
  questions: [
    {
      prompt: "Where are the study desks and laptops?",
      options: ["In the North Wing", "On the second floor", "Next to the help desk"],
      answer: 1,
    },
    {
      prompt: "What is on the ground floor?",
      options: ["The rare books collection", "The quiet zone", "The help desk and newspaper lounge"],
      answer: 2,
    },
    {
      prompt: "When does the rare books collection open?",
      options: ["At 8 am", "At 10 am", "At noon"],
      answer: 1,
    },
    {
      prompt: "How many books can students borrow at a time?",
      options: ["Four", "Six", "Eight"],
      answer: 2,
    },
    {
      prompt: "Which facility is closed on Sundays?",
      options: ["The café", "The help desk", "The quiet zone"],
      answer: 0,
    },
  ] satisfies ChoiceQuestion[],
};

export const TFNG_OPTIONS = ["True", "False", "Not given"] as const;
export type TfngAnswer = (typeof TFNG_OPTIONS)[number];

export const READING = {
  title: "Urban Vertical Farming & Water Efficiency",
  excerptLines: 6,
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
  ] satisfies { statement: string; answer: TfngAnswer }[],
};

export const WRITING = {
  prompt: "Should universities teach practical job skills instead of academic theory?",
  targetWords: 100,
};

export const SPEAKING = {
  prompt: "Describe a skill you learned that helped you in your studies or work.",
  cues: ["What the skill was", "How and when you learned it", "Why it helps you"],
  maxSeconds: 60,
  minSeconds: 3,
};
