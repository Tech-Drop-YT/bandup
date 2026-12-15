/**
 * Full practice tests: the shape every flow uses, plus rich sample tests shown while
 * public.tests_bank has no readable rows (empty table, no trial/Pro, or no .env), so every
 * flow can be tried straight away. Sample ids start with "sample-" and are never sent to
 * Supabase as a test_id.
 */
import type { Module, PracticeTest } from "@/lib/dashboard";
import { listeningScriptFor, listeningSecondsFor } from "@/content/listening/audio";

export type QuestionKind = "mcq" | "tfng" | "gap";

export type TestQuestion = {
  id: string;
  kind: QuestionKind;
  prompt: string;
  /** MCQ choices. True/False/Not Given questions use TFNG_CHOICES. */
  options?: string[];
  /** The correct answer as it should be shown (option text for MCQ, "True"/"False"/"Not Given"). */
  answer: string;
  /** Other spellings accepted for fill-in-the-blank answers. */
  accepted?: string[];
  /** "ONE WORD ONLY", "NO MORE THAN TWO WORDS AND/OR A NUMBER". */
  wordLimit?: string;
  skill_tag: string;
  explanation?: string;
};

export const TFNG_CHOICES = ["True", "False", "Not Given"] as const;

export type WritingTaskType = "task1_academic" | "task1_general" | "task2";
export type ChartData = { title: string; unit: string; series: { label: string; value: number }[] };

export type SpeakingScript = {
  part1: string[];
  cueCard: { topic: string; points: string[] };
  /** Used when the AI can't build Part 3 questions from the Part 2 answer. */
  part3: string[];
};

export type FullTest = PracticeTest & {
  /** Practice time limit in seconds. */
  timeLimitSeconds: number;
  passageTitle?: string;
  passage?: string[];
  audioUrl?: string | null;
  /** Listening script: read aloud by text-to-speech when there is no audio file. */
  transcript?: string;
  /** Listening: seconds the clip lasts when it has to be simulated. */
  audioSeconds?: number;
  questions: TestQuestion[];
  taskType?: WritingTaskType;
  prompt?: string;
  chart?: ChartData;
  imageUrl?: string | null;
  minWords?: number;
  speaking?: SpeakingScript;
};

/** A Listening sample whose script (and recordings) live in src/content/listening/scripts.json. */
function listeningTest(
  id: string,
  title: string,
  difficulty: FullTest["difficulty"],
  test_type: FullTest["test_type"],
  skill_tags: string[],
  questions: TestQuestion[],
): FullTest {
  const transcript = listeningScriptFor(id);
  return {
    id,
    module: "listening",
    title,
    difficulty,
    test_type,
    questionCount: questions.length,
    // Every tag a question uses, so the daily plan can match it to a weak spot.
    skill_tags: [...new Set([...skill_tags, ...questions.map((q) => q.skill_tag)])],
    timeLimitSeconds: 8 * 60,
    audioSeconds: listeningSecondsFor(id) ?? Math.round((transcript ?? "").split(/\s+/).length / 2.5 + 5),
    transcript,
    questions,
  };
}

const LISTENING_TESTS: FullTest[] = [
  {
    id: "sample-listening-riverside",
    module: "listening",
    title: "Riverside Wing Tour",
    difficulty: "medium",
    test_type: "academic",
    questionCount: 6,
    skill_tags: ["map_labelling", "detail_listening", "numbers_and_times"],
    timeLimitSeconds: 8 * 60,
    audioSeconds: listeningSecondsFor("sample-listening-riverside") ?? 60,
    transcript: listeningScriptFor("sample-listening-riverside"),
    questions: [
      { id: "l1", kind: "mcq", prompt: "When did the Riverside Wing open?", options: ["2009", "2019", "2016"], answer: "2019", skill_tag: "numbers_and_times" },
      { id: "l2", kind: "gap", prompt: "The wing was designed by the architect Tomas ______.", answer: "Herrera", wordLimit: "ONE WORD ONLY", skill_tag: "spelling_names" },
      { id: "l3", kind: "mcq", prompt: "What is straight ahead as you walk in?", options: ["The gift shop", "The cloakroom", "The information desk"], answer: "The cloakroom", skill_tag: "map_labelling" },
      { id: "l4", kind: "gap", prompt: "A locker costs one ______, which is returned with the key.", answer: "pound", accepted: ["pound", "£1", "1 pound", "one pound"], wordLimit: "ONE WORD AND/OR A NUMBER", skill_tag: "detail_listening" },
      { id: "l5", kind: "mcq", prompt: "Where is the children's discovery zone?", options: ["Ground floor", "First floor", "Second floor"], answer: "Second floor", skill_tag: "map_labelling" },
      { id: "l6", kind: "gap", prompt: "The last guided tour starts at ______.", answer: "4:15", accepted: ["4:15", "4.15", "four fifteen", "16:15", "4:15 pm", "quarter past four"], wordLimit: "A TIME", skill_tag: "numbers_and_times" },
    ],
  },
  {
    id: "sample-listening-sports",
    module: "listening",
    title: "Community Sports Course Booking",
    difficulty: "easy",
    test_type: "general",
    questionCount: 6,
    skill_tags: ["form_completion", "spelling_names", "numbers_and_times"],
    timeLimitSeconds: 8 * 60,
    audioSeconds: listeningSecondsFor("sample-listening-sports") ?? 60,
    transcript: listeningScriptFor("sample-listening-sports"),
    questions: [
      { id: "s1", kind: "gap", prompt: "Surname: ______", answer: "Okafor", wordLimit: "ONE WORD ONLY", skill_tag: "spelling_names" },
      { id: "s2", kind: "mcq", prompt: "On which day does the course run?", options: ["Monday", "Tuesday", "Thursday"], answer: "Tuesday", skill_tag: "form_completion" },
      { id: "s3", kind: "gap", prompt: "Course length: ______ weeks", answer: "8", accepted: ["8", "eight"], wordLimit: "A NUMBER", skill_tag: "numbers_and_times" },
      { id: "s4", kind: "gap", prompt: "Price Daniel pays: £______", answer: "65", accepted: ["65", "sixty-five", "sixty five", "£65"], wordLimit: "A NUMBER", skill_tag: "numbers_and_times" },
      { id: "s5", kind: "mcq", prompt: "What does the centre provide?", options: ["Towels", "Goggles", "Swimming caps"], answer: "Swimming caps", skill_tag: "detail_listening" },
      { id: "s6", kind: "gap", prompt: "Before the first session, fill in a ______ form.", answer: "health", wordLimit: "ONE WORD ONLY", skill_tag: "form_completion" },
    ],
  },
  listeningTest("sample-listening-homestay", "Homestay Booking Form", "easy", "general", ["form_completion", "spelling_names", "numbers_and_times"], [
    { id: "h1", kind: "gap", prompt: "Surname: ______", answer: "Rashid", wordLimit: "ONE WORD ONLY", skill_tag: "spelling_names" },
    { id: "h2", kind: "gap", prompt: "Age: ______", answer: "23", accepted: ["23", "twenty-three", "twenty three"], wordLimit: "A NUMBER", skill_tag: "numbers_and_times" },
    { id: "h3", kind: "gap", prompt: "Length of stay: ______ weeks", answer: "12", accepted: ["12", "twelve"], wordLimit: "A NUMBER", skill_tag: "numbers_and_times" },
    { id: "h4", kind: "gap", prompt: "Diet: vegetarian, and no ______", answer: "eggs", accepted: ["eggs", "egg"], wordLimit: "ONE WORD ONLY", skill_tag: "form_completion" },
    { id: "h5", kind: "mcq", prompt: "Where do most host families live?", options: ["Greenfield", "Northgate", "Southfield"], answer: "Northgate", skill_tag: "detail_listening" },
    { id: "h6", kind: "mcq", prompt: "What kind of family does Ahmed want?", options: ["With children", "Without children", "With pets"], answer: "Without children", skill_tag: "detail_listening" },
    { id: "h7", kind: "gap", prompt: "Weekly fee: £______", answer: "160", accepted: ["160", "£160", "one hundred and sixty", "one hundred sixty"], wordLimit: "A NUMBER", skill_tag: "numbers_and_times" },
    { id: "h8", kind: "gap", prompt: "Meal not included: ______", answer: "lunch", wordLimit: "ONE WORD ONLY", skill_tag: "form_completion" },
  ]),
  listeningTest("sample-listening-cycling", "Coastal Bike Tour Briefing", "medium", "general", ["note_completion", "detail_listening", "numbers_and_times"], [
    { id: "c1", kind: "gap", prompt: "Total distance: about ______ kilometres", answer: "25", accepted: ["25", "twenty-five", "twenty five"], wordLimit: "A NUMBER", skill_tag: "numbers_and_times" },
    { id: "c2", kind: "mcq", prompt: "What should riders do if their helmet moves?", options: ["Tighten the straps", "Ask for a smaller one", "Wear a cap underneath"], answer: "Ask for a smaller one", skill_tag: "detail_listening" },
    { id: "c3", kind: "gap", prompt: "The big hill comes just after the ______.", answer: "lighthouse", wordLimit: "ONE WORD ONLY", skill_tag: "map_labelling" },
    { id: "c4", kind: "mcq", prompt: "What can people often see at Pelican Point?", options: ["Whales", "Dolphins", "Seals"], answer: "Dolphins", skill_tag: "detail_listening" },
    { id: "c5", kind: "gap", prompt: "Lunch is at a seafood restaurant in ______ Bay.", answer: "Stanton", wordLimit: "ONE WORD ONLY", skill_tag: "spelling_names" },
    { id: "c6", kind: "mcq", prompt: "What is NOT included in the ticket?", options: ["Lunch", "Drinks", "The bike"], answer: "Drinks", skill_tag: "detail_listening" },
    { id: "c7", kind: "gap", prompt: "Expected return time: ______", answer: "3:30", accepted: ["3:30", "3.30", "half past three", "15:30", "three thirty", "3:30 pm"], wordLimit: "A TIME", skill_tag: "numbers_and_times" },
    { id: "c8", kind: "gap", prompt: "The emergency number is on the ______ card.", answer: "orange", wordLimit: "ONE WORD ONLY", skill_tag: "note_completion" },
  ]),
  listeningTest("sample-listening-city-birds", "Lecture: How Birds Adapt to Cities", "hard", "academic", ["note_completion", "detail_listening", "numbers_and_times"], [
    { id: "u1", kind: "gap", prompt: "Cities offer a steady supply of seeds and ______ in winter.", answer: "scraps", wordLimit: "ONE WORD ONLY", skill_tag: "note_completion" },
    { id: "u2", kind: "gap", prompt: "Researchers in ______ found that city robins sing at night.", answer: "Sheffield", wordLimit: "ONE WORD ONLY", skill_tag: "spelling_names" },
    { id: "u3", kind: "mcq", prompt: "How do great tits sing in noisy areas?", options: ["At night", "At a higher pitch", "More quietly"], answer: "At a higher pitch", skill_tag: "detail_listening" },
    { id: "u4", kind: "mcq", prompt: "Where do peregrine falcons naturally nest?", options: ["On cliffs", "In trees", "On the ground"], answer: "On cliffs", skill_tag: "detail_listening" },
    { id: "u5", kind: "gap", prompt: "Breeding pairs of peregrines in London: more than ______", answer: "30", accepted: ["30", "thirty"], wordLimit: "A NUMBER", skill_tag: "numbers_and_times" },
    { id: "u6", kind: "gap", prompt: "Window collisions kill up to one ______ birds a year in the US.", answer: "billion", wordLimit: "ONE WORD ONLY", skill_tag: "note_completion" },
    { id: "u7", kind: "gap", prompt: "Some architects use ______ glass that birds can see.", answer: "patterned", wordLimit: "ONE WORD ONLY", skill_tag: "note_completion" },
    { id: "u8", kind: "gap", prompt: "Reading for next week: chapter ______", answer: "4", accepted: ["4", "four"], wordLimit: "A NUMBER", skill_tag: "numbers_and_times" },
  ]),
  listeningTest("sample-listening-project", "Students Plan a Presentation", "medium", "academic", ["detail_listening", "numbers_and_times", "multiple_choice"], [
    { id: "p1", kind: "gap", prompt: "Presentation date: ______ May", answer: "22", accepted: ["22", "22nd", "twenty-second", "twenty second"], wordLimit: "A NUMBER", skill_tag: "numbers_and_times" },
    { id: "p2", kind: "gap", prompt: "Time for questions: ______ minutes", answer: "5", accepted: ["5", "five"], wordLimit: "A NUMBER", skill_tag: "numbers_and_times" },
    { id: "p3", kind: "gap", prompt: "Customers surveyed: ______", answer: "90", accepted: ["90", "ninety"], wordLimit: "A NUMBER", skill_tag: "numbers_and_times" },
    { id: "p4", kind: "mcq", prompt: "What was the customers' main complaint?", options: ["The prices", "The long queues", "The menu"], answer: "The long queues", skill_tag: "multiple_choice" },
    { id: "p5", kind: "mcq", prompt: "Who will make the slides?", options: ["Lena", "Marco", "Both of them"], answer: "Lena", skill_tag: "multiple_choice" },
    { id: "p6", kind: "gap", prompt: "Maximum length of the handout: ______ page", answer: "one", accepted: ["one", "1"], wordLimit: "ONE WORD OR A NUMBER", skill_tag: "detail_listening" },
    { id: "p7", kind: "gap", prompt: "Practice on Thursday at ______ o'clock", answer: "three", accepted: ["three", "3", "3:00", "3 pm"], wordLimit: "ONE WORD OR A NUMBER", skill_tag: "numbers_and_times" },
  ]),
];

const READING_TESTS: FullTest[] = [
  {
    id: "sample-reading-microclimates",
    module: "reading",
    title: "Urban Microclimates",
    difficulty: "medium",
    test_type: "academic",
    questionCount: 7,
    skill_tags: ["true_false_not_given", "detail_scanning", "sentence_completion"],
    timeLimitSeconds: 20 * 60,
    passageTitle: "Urban Microclimates",
    passage: [
      "Cities are usually warmer than the countryside around them, a pattern known as the urban heat island effect. On calm summer nights the difference can exceed seven degrees Celsius. Dark roofs, roads and car parks absorb sunlight during the day and release the stored heat slowly after sunset, while the lack of vegetation means less cooling through evaporation.",
      "Within a single city, however, conditions vary sharply from street to street. Researchers call these small zones microclimates. A narrow street lined with tall buildings may stay cool in the morning because it is shaded, yet trap hot air in the evening because wind cannot pass through it. A park only a few hundred metres away can be several degrees cooler at the same moment.",
      "Planners are now using this knowledge to design healthier neighbourhoods. In Melbourne, a programme to plant thousands of street trees aims to double canopy cover by 2040. Studies suggest that a mature tree can lower the surface temperature of the pavement beneath it by up to twenty degrees. Other cities have painted roofs white, a cheap method that reflects up to eighty percent of incoming sunlight.",
      "Not every solution works everywhere. Reflective pavements can bounce heat onto pedestrians and nearby walls, making streets feel hotter at head height. For this reason, experts recommend combining several measures, such as shade, water features and better airflow, and testing them with sensors before they are used across a whole city.",
    ],
    questions: [
      { id: "r1", kind: "tfng", prompt: "On some summer nights, cities can be more than seven degrees warmer than nearby rural areas.", answer: "True", skill_tag: "true_false_not_given", explanation: "Paragraph 1: 'the difference can exceed seven degrees Celsius'." },
      { id: "r2", kind: "tfng", prompt: "Narrow streets with tall buildings stay cool throughout the day.", answer: "False", skill_tag: "true_false_not_given", explanation: "Paragraph 2: they are cool in the morning but trap hot air in the evening." },
      { id: "r3", kind: "tfng", prompt: "Melbourne's tree programme is funded by private companies.", answer: "Not Given", skill_tag: "true_false_not_given", explanation: "The passage never says who pays for the programme." },
      { id: "r4", kind: "mcq", prompt: "Why do cities cool slowly after sunset?", options: ["Wind speeds are higher at night", "Hard surfaces release stored heat", "Parks block the cool air", "Street lights produce heat"], answer: "Hard surfaces release stored heat", skill_tag: "detail_scanning" },
      { id: "r5", kind: "mcq", prompt: "What problem can reflective pavements cause?", options: ["They are expensive to paint", "They make streets hotter at head height", "They damage tree roots", "They stop evaporation"], answer: "They make streets hotter at head height", skill_tag: "detail_scanning" },
      { id: "r6", kind: "gap", prompt: "White roofs can reflect up to ______ percent of incoming sunlight.", answer: "80", accepted: ["80", "eighty"], wordLimit: "A NUMBER", skill_tag: "sentence_completion" },
      { id: "r7", kind: "gap", prompt: "Experts suggest testing measures with ______ before using them city-wide.", answer: "sensors", accepted: ["sensors"], wordLimit: "ONE WORD ONLY", skill_tag: "sentence_completion" },
    ],
  },
  {
    id: "sample-reading-gliders",
    module: "reading",
    title: "Autonomous Ocean Gliders",
    difficulty: "hard",
    test_type: "academic",
    questionCount: 6,
    skill_tags: ["true_false_not_given", "inference", "summary_completion"],
    timeLimitSeconds: 20 * 60,
    passageTitle: "Autonomous Ocean Gliders",
    passage: [
      "Ocean gliders are torpedo-shaped robots that travel through the sea without propellers. Instead, they change their buoyancy by pumping oil between an internal reservoir and an external bladder. As the glider becomes heavier than the surrounding water it sinks, and its wings turn part of that downward motion into forward movement. When it grows lighter again, it rises, tracing a saw-tooth path that can continue for months.",
      "Because they use so little energy, a single glider can cross thousands of kilometres on one set of batteries. Each time it surfaces, it sends its data to scientists by satellite and receives new instructions. This allows researchers to steer a fleet of gliders into a developing storm, a task that would be far too dangerous for a crewed ship.",
      "The sensors on board measure temperature, salinity and oxygen, and some models also record sound, which helps biologists track whales. However, gliders are slow, rarely moving faster than one kilometre per hour, so strong currents can push them off course. Engineers are now experimenting with hybrid designs that add a small propeller for short bursts of speed.",
    ],
    questions: [
      { id: "g1", kind: "tfng", prompt: "Gliders move forward by using a propeller most of the time.", answer: "False", skill_tag: "true_false_not_given" },
      { id: "g2", kind: "tfng", prompt: "Gliders can send data to scientists while underwater.", answer: "False", skill_tag: "true_false_not_given", explanation: "They send data 'each time it surfaces'." },
      { id: "g3", kind: "tfng", prompt: "Gliders were first developed by the navy.", answer: "Not Given", skill_tag: "true_false_not_given" },
      { id: "g4", kind: "mcq", prompt: "Why are gliders useful for studying storms?", options: ["They move faster than ships", "They can be sent where crewed ships cannot safely go", "They do not need satellites", "They measure wind speed"], answer: "They can be sent where crewed ships cannot safely go", skill_tag: "inference" },
      { id: "g5", kind: "gap", prompt: "A glider sinks and rises by changing its ______.", answer: "buoyancy", wordLimit: "ONE WORD ONLY", skill_tag: "summary_completion" },
      { id: "g6", kind: "gap", prompt: "Some gliders record ______, which helps biologists track whales.", answer: "sound", wordLimit: "ONE WORD ONLY", skill_tag: "summary_completion" },
    ],
  },
  {
    id: "sample-reading-library",
    module: "reading",
    title: "City Library Membership",
    difficulty: "easy",
    test_type: "general",
    questionCount: 5,
    skill_tags: ["detail_scanning", "true_false_not_given"],
    timeLimitSeconds: 15 * 60,
    passageTitle: "Joining Northgate City Library",
    passage: [
      "Membership of Northgate City Library is free for anyone who lives, works or studies in the city. To join, bring photo ID and a document showing your address, such as a utility bill dated within the last three months.",
      "Adult members may borrow up to twelve items at a time for three weeks. Items can be renewed online twice, unless another member has reserved them. Late returns are charged at 25p per item per day, up to a maximum of £5 per item. Children's books carry no late fees.",
      "The study rooms on the second floor can be booked for up to two hours a day. Wi-Fi is available throughout the building, and printing costs 10p per black-and-white page.",
    ],
    questions: [
      { id: "c1", kind: "tfng", prompt: "People who work in the city can join the library for free.", answer: "True", skill_tag: "true_false_not_given" },
      { id: "c2", kind: "tfng", prompt: "A bank card is accepted as proof of address.", answer: "Not Given", skill_tag: "true_false_not_given" },
      { id: "c3", kind: "gap", prompt: "Adults can borrow up to ______ items at once.", answer: "12", accepted: ["12", "twelve"], wordLimit: "A NUMBER", skill_tag: "detail_scanning" },
      { id: "c4", kind: "mcq", prompt: "What is the highest late fee for one adult item?", options: ["25p", "£2", "£5", "There is no limit"], answer: "£5", skill_tag: "detail_scanning" },
      { id: "c5", kind: "gap", prompt: "Study rooms can be booked for a maximum of ______ hours per day.", answer: "2", accepted: ["2", "two"], wordLimit: "A NUMBER", skill_tag: "detail_scanning" },
    ],
  },
];

const WRITING_TESTS: FullTest[] = [
  {
    id: "sample-writing-remote-work",
    module: "writing",
    title: "Remote Work and Productivity",
    difficulty: "medium",
    test_type: "both",
    questionCount: 1,
    skill_tags: ["task_response", "coherence_cohesion"],
    timeLimitSeconds: 40 * 60,
    taskType: "task2",
    minWords: 250,
    prompt:
      "Some people believe that working from home makes employees more productive, while others think it harms teamwork and performance.\n\nDiscuss both views and give your own opinion.\n\nGive reasons for your answer and include any relevant examples from your own knowledge or experience.",
    questions: [],
  },
  {
    id: "sample-writing-commuting-chart",
    module: "writing",
    title: "How People Commute (Task 1)",
    difficulty: "medium",
    test_type: "academic",
    questionCount: 1,
    skill_tags: ["data_description", "lexical_resource"],
    timeLimitSeconds: 20 * 60,
    taskType: "task1_academic",
    minWords: 150,
    prompt:
      "The bar chart shows the percentage of workers in one city who used different types of transport to get to work in 2024.\n\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant.",
    chart: {
      title: "Main way of travelling to work, 2024",
      unit: "%",
      series: [
        { label: "Car", value: 38 },
        { label: "Bus", value: 22 },
        { label: "Train", value: 17 },
        { label: "Bicycle", value: 12 },
        { label: "Walking", value: 11 },
      ],
    },
    questions: [],
  },
  {
    id: "sample-writing-landlord-letter",
    module: "writing",
    title: "Letter to Your Landlord",
    difficulty: "easy",
    test_type: "general",
    questionCount: 1,
    skill_tags: ["task_achievement", "tone_register"],
    timeLimitSeconds: 20 * 60,
    taskType: "task1_general",
    minWords: 150,
    prompt:
      "The heating in your flat has stopped working.\n\nWrite a letter to your landlord. In your letter:\n• describe the problem\n• explain how it is affecting you\n• say what you would like the landlord to do",
    questions: [],
  },
];

const SPEAKING_TESTS: FullTest[] = [
  {
    id: "sample-speaking-journeys",
    module: "speaking",
    title: "Hometown & a Memorable Journey",
    difficulty: "medium",
    test_type: "both",
    questionCount: 3,
    skill_tags: ["fluency_coherence", "lexical_resource"],
    timeLimitSeconds: 14 * 60,
    speaking: {
      part1: ["Where is your hometown, and what is it like?", "What do you usually do at the weekend?", "Do you prefer travelling by bus or by train? Why?"],
      cueCard: {
        topic: "Describe a memorable journey you have taken.",
        points: ["where you went", "who you went with", "how you travelled", "and explain why this journey was memorable for you"],
      },
      part3: [
        "Why do you think people enjoy travelling to new places?",
        "How has tourism changed in your country in recent years?",
        "Do you think people will travel less in the future? Why or why not?",
      ],
    },
    questions: [],
  },
  {
    id: "sample-speaking-technology",
    module: "speaking",
    title: "Work, Study & a Useful App",
    difficulty: "hard",
    test_type: "both",
    questionCount: 3,
    skill_tags: ["grammar_range", "pronunciation"],
    timeLimitSeconds: 14 * 60,
    speaking: {
      part1: ["Do you work or are you a student?", "What do you enjoy most about your studies or job?", "How often do you use your phone during the day?"],
      cueCard: {
        topic: "Describe an app or website that you find very useful.",
        points: ["what it is", "how you found out about it", "what you use it for", "and explain why it is so useful to you"],
      },
      part3: [
        "How has technology changed the way people learn?",
        "Are there any disadvantages to depending on apps in daily life?",
        "Should schools teach children how to use technology responsibly?",
      ],
    },
    questions: [],
  },
];

export const SAMPLE_FULL_TESTS: FullTest[] = [...LISTENING_TESTS, ...READING_TESTS, ...WRITING_TESTS, ...SPEAKING_TESTS];

/** Summaries for lists (Practice Hub, all tests). */
export const SAMPLE_TESTS: PracticeTest[] = SAMPLE_FULL_TESTS.map(({ id, module, title, difficulty, test_type, questionCount, skill_tags }) => ({
  id,
  module,
  title,
  difficulty,
  test_type,
  questionCount,
  skill_tags,
}));

export function isSampleId(id: string): boolean {
  return id.startsWith("sample-");
}

export function sampleTest(id: string): FullTest | null {
  return SAMPLE_FULL_TESTS.find((t) => t.id === id) ?? null;
}

export function firstSample(module: Module, testType?: "academic" | "general"): FullTest {
  const list = SAMPLE_FULL_TESTS.filter((t) => t.module === module);
  return list.find((t) => !testType || t.test_type === testType || t.test_type === "both") ?? list[0];
}

/** Full mock exam timings (seconds). The sample tests are single sections, so the mock is scaled down. */
export const MOCK_TIMINGS = {
  listeningAnswerSeconds: 4 * 60,
  readingSeconds: 20 * 60,
  writingSeconds: 40 * 60,
} as const;

/**
 * Part 3 questions matched to the cue card topic, used when the AI can't write follow-ups
 * (timeout, offline, upload failed) so the student can always finish the test.
 */
const PART3_BANK: { match: RegExp; questions: string[] }[] = [
  { match: /skill|learn|course|lesson|teach/i, questions: ["Which skills do you think are most important for young people to learn today?", "Is it better to learn a skill from a teacher or by yourself online?", "How might the skills people need for work change in the next twenty years?"] },
  { match: /app|website|phone|technology|computer|internet|online/i, questions: ["How has technology changed the way people learn?", "Are there any disadvantages to depending on apps in daily life?", "Should schools teach children how to use technology responsibly?"] },
  { match: /journey|trip|travel|holiday|visit|place|city|town/i, questions: ["Why do you think people enjoy travelling to new places?", "How has tourism changed in your country in recent years?", "Do you think people will travel less in the future? Why or why not?"] },
  { match: /person|friend|teacher|family|someone|admire|influen/i, questions: ["What qualities make someone a good role model?", "Do famous people have a responsibility to behave well in public?", "How do the people we admire change as we grow older?"] },
  { match: /book|film|movie|story|music|song|art/i, questions: ["Why do some stories stay popular for many generations?", "Do you think reading for pleasure is less common than it used to be?", "Should governments spend money supporting the arts?"] },
  { match: /event|celebrat|festival|party|wedding|occasion/i, questions: ["Why are celebrations important in people's lives?", "How have traditional celebrations changed in your country?", "Do you think big public events are worth the money they cost?"] },
  { match: /food|meal|restaurant|cook|dish/i, questions: ["How have eating habits changed in your country recently?", "Should schools teach children how to cook?", "Why do people enjoy trying food from other cultures?"] },
  { match: /work|job|career|company|business/i, questions: ["What makes a job satisfying for most people?", "Is it better to stay with one company or change jobs often?", "How will working life be different for the next generation?"] },
];

export function part3ForTopic(topic: string): string[] {
  return (
    PART3_BANK.find((b) => b.match.test(topic))?.questions ?? [
      "Why do you think this topic matters to people in your country?",
      "How has this changed compared with your parents' generation?",
      "What changes do you expect to see in the future?",
    ]
  );
}
