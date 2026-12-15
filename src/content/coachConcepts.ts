import type { CoachCategory, CoachItem, CoachTeach } from "@/lib/drills/types";

/**
 * Built-in coach lessons: one per common IELTS mistake pattern. Each has a lesson card, a
 * second way to explain it (shown after a failed round) and a bank of practice items that
 * the app shuffles, so a student rarely sees the same item twice in a row. The `drills` Edge
 * Function writes fresh items on top of these; these alone keep the coach working offline.
 */
export type Concept = {
  id: string;
  name: string;
  category: CoachCategory;
  /** Weakness / vault tags this concept teaches. */
  match: RegExp;
  teach: CoachTeach;
  reteach: CoachTeach;
  items: CoachItem[];
};

export const CONCEPTS: Concept[] = [
  {
    id: "sva",
    name: "Subject–verb agreement",
    category: "grammar",
    match: /subject_verb|agreement/,
    teach: {
      explain: "The verb must match its subject. One thing takes a singular verb (is, has, lives). Two or more take a plural verb (are, have, live).",
      examples: [
        { wrong: "Many people believes that cities are unsafe.", right: "Many people believe that cities are unsafe." },
        { wrong: "The number of cars have doubled.", right: "The number of cars has doubled." },
      ],
      tip: "Find the real subject first. Ignore the words between it and the verb.",
      trap: "'The number of …' is singular. 'A number of …' is plural.",
    },
    reteach: {
      explain: "Ask yourself: who or what is doing the action? Cover the middle of the sentence with your finger and read the subject straight into the verb.",
      examples: [
        { wrong: "The quality of the roads are poor.", right: "The quality of the roads is poor." },
        { wrong: "Each of the students have a laptop.", right: "Each of the students has a laptop." },
      ],
      tip: "'Each', 'every', 'everyone' and 'nobody' always take a singular verb.",
    },
    items: [
      { type: "fix", wrong: "Children who plays sport are healthier.", right: "Children who play sport are healthier.", why: "'Children' is plural, so 'play'." },
      { type: "fix", wrong: "The price of houses have risen sharply.", right: "The price of houses has risen sharply.", why: "The subject is 'the price', which is singular." },
      { type: "fix", wrong: "Everyone in the class want a break.", right: "Everyone in the class wants a break.", why: "'Everyone' takes a singular verb." },
      { type: "fix", wrong: "Public transport in big cities are cheap.", right: "Public transport in big cities is cheap.", why: "'Public transport' is one uncountable thing." },
      { type: "fix", wrong: "A number of studies shows this trend.", right: "A number of studies show this trend.", why: "'A number of' means 'many', so it is plural." },
      { type: "fix", wrong: "The government have to act now.", right: "The government has to act now.", why: "In IELTS writing, treat 'the government' as singular." },
      { type: "fix", wrong: "Social media influence young people.", right: "Social media influences young people.", why: "'Social media' is normally treated as singular." },
      { type: "choose", prompt: "Pick the correct verb", question: "Neither the teacher nor the students ____ ready.", options: ["were", "was", "is"], answer: "were", why: "With 'neither … nor', the verb matches the nearer subject: 'students'." },
      { type: "choose", prompt: "Pick the correct verb", question: "Information about the courses ____ available online.", options: ["is", "are"], answer: "is", why: "'Information' is uncountable, so it is singular." },
      { type: "choose", prompt: "Pick the correct sentence", options: ["The number of tourists has fallen.", "The number of tourists have fallen."], answer: "The number of tourists has fallen.", why: "'The number of' is singular." },
      { type: "fix", wrong: "One of the main reasons are cost.", right: "One of the main reasons is cost.", why: "The subject is 'one', not 'reasons'." },
    ],
  },
  {
    id: "articles",
    name: "Articles and prepositions",
    category: "grammar",
    match: /article|preposition/,
    teach: {
      explain: "Use 'a' or 'an' for one thing mentioned for the first time, and 'the' for something specific or already known. Many verbs and nouns come with a fixed preposition.",
      examples: [
        { wrong: "Government should invest on schools.", right: "The government should invest in schools." },
        { wrong: "It is an useful skill.", right: "It is a useful skill." },
      ],
      tip: "Learn verbs with their preposition as one chunk: invest in, depend on, focus on, result in.",
      trap: "'An' goes before a vowel SOUND: an hour, a university.",
    },
    reteach: {
      explain: "Plural or uncountable nouns used in general need no article: 'Students need sleep.' Once you mean specific ones, add 'the': 'The students in my class need more sleep.'",
      examples: [
        { wrong: "The pollution is a serious problem.", right: "Pollution is a serious problem." },
        { wrong: "People are worried for their jobs.", right: "People are worried about their jobs." },
      ],
      tip: "General idea, no article. Specific one, 'the'.",
    },
    items: [
      { type: "fix", wrong: "Many people depend in their cars.", right: "Many people depend on their cars.", why: "We say 'depend on'." },
      { type: "fix", wrong: "This could result to higher prices.", right: "This could result in higher prices.", why: "We say 'result in'." },
      { type: "fix", wrong: "She has an unique opportunity.", right: "She has a unique opportunity.", why: "'Unique' starts with a 'you' sound, so 'a'." },
      { type: "fix", wrong: "The technology changes the way we live.", right: "Technology changes the way we live.", why: "Technology in general needs no article." },
      { type: "fix", wrong: "Students should focus at their studies.", right: "Students should focus on their studies.", why: "We say 'focus on'." },
      { type: "fix", wrong: "I waited for a hour.", right: "I waited for an hour.", why: "'Hour' starts with a vowel sound." },
      { type: "choose", prompt: "Fill the gap", question: "There has been a sharp increase ____ house prices.", options: ["in", "of", "on"], answer: "in", why: "An increase IN something; an increase OF 5%." },
      { type: "choose", prompt: "Fill the gap", question: "Young people are more aware ____ climate change.", options: ["of", "about", "for"], answer: "of", why: "We say 'aware of'." },
      { type: "choose", prompt: "Pick the correct sentence", options: ["The environment is under threat.", "Environment is under threat."], answer: "The environment is under threat.", why: "'The environment' is a fixed phrase with 'the'." },
      { type: "match", prompt: "Match each word with its preposition", pairs: [["invest", "in"], ["depend", "on"], ["aware", "of"], ["responsible", "for"]] },
    ],
  },
  {
    id: "tenses",
    name: "Choosing the right tense",
    category: "grammar",
    match: /tense/,
    teach: {
      explain: "Use the past simple for a finished time (in 2019, last year). Use the present perfect for a period that is still open (since 2019, recently, so far).",
      examples: [
        { wrong: "I live here since 2019.", right: "I have lived here since 2019." },
        { wrong: "Sales have risen in 2015.", right: "Sales rose in 2015." },
      ],
      tip: "'Since' and 'for' with a period up to now: present perfect. A date in the past: past simple.",
      trap: "In Task 1, past years always take the past simple.",
    },
    reteach: {
      explain: "Picture a timeline. If the action sits at a closed point in the past, use the past simple. If the line runs up to today, use have/has + past participle.",
      examples: [
        { wrong: "When I was a child, I have visited London.", right: "When I was a child, I visited London." },
        { wrong: "Prices increase steadily over the last decade.", right: "Prices have increased steadily over the last decade." },
      ],
      tip: "'Over the last …' and 'in recent years' usually take the present perfect.",
    },
    items: [
      { type: "fix", wrong: "The figure falls to 20% in 2010.", right: "The figure fell to 20% in 2010.", why: "2010 is a finished time." },
      { type: "fix", wrong: "I am studying English for five years.", right: "I have been studying English for five years.", why: "'For five years' up to now needs the present perfect." },
      { type: "fix", wrong: "Technology has changed a lot in 1990.", right: "Technology changed a lot in 1990.", why: "A past date takes the past simple." },
      { type: "fix", wrong: "Since then, the number grew.", right: "Since then, the number has grown.", why: "'Since then' runs up to now." },
      { type: "fix", wrong: "Last year I have started a new job.", right: "Last year I started a new job.", why: "'Last year' is finished time." },
      { type: "choose", prompt: "Pick the correct verb", question: "In 2005, only 10% of homes ____ internet access.", options: ["had", "have had", "have"], answer: "had", why: "A past year takes the past simple." },
      { type: "choose", prompt: "Pick the correct verb", question: "Online shopping ____ very popular in recent years.", options: ["has become", "became", "becomes"], answer: "has become", why: "'In recent years' runs up to now." },
      { type: "choose", prompt: "Pick the correct sentence", options: ["By 2030, the population will have doubled.", "By 2030, the population will double."], answer: "By 2030, the population will have doubled.", why: "'By + future date' takes the future perfect." },
      { type: "say", text: "I have lived in this city since I was ten.", tip: "Link 'have lived' smoothly: 'I've lived'." },
    ],
  },
  {
    id: "word_choice",
    name: "Precise, Band 7+ words",
    category: "wording",
    match: /vocabulary_precision|word_choice|lexical/,
    teach: {
      explain: "Examiners reward precise words over general ones. 'Very big problem' is clear but plain; 'a serious problem' or 'a pressing issue' shows range.",
      examples: [
        { wrong: "This is a very big problem.", right: "This is a serious problem." },
        { wrong: "Things like cars make pollution.", right: "Vehicles such as cars cause pollution." },
      ],
      tip: "Replace 'very + adjective' with one stronger adjective, and 'things' with the real noun.",
      trap: "Don't force rare words. A precise common word beats a wrong fancy one.",
    },
    reteach: {
      explain: "Think of the exact meaning you want. Is the problem big, or urgent, or widespread? Each has its own word: pressing, widespread, severe.",
      examples: [
        { wrong: "The government should do good things for people.", right: "The government should improve public services." },
        { wrong: "It is a bad effect.", right: "It is a harmful effect." },
      ],
      tip: "Ask 'big in what way?' and pick the word that answers it.",
    },
    items: [
      { type: "choose", prompt: "Pick the Band 8 word", question: "Air pollution is a ____ issue in many cities. (very big)", options: ["pressing", "very big", "huge big"], answer: "pressing", why: "'Pressing' means urgent and important." },
      { type: "choose", prompt: "Pick the Band 8 word", question: "The number of users ____ between 2010 and 2020. (went up a lot)", options: ["rose sharply", "went up a lot", "got bigger"], answer: "rose sharply", why: "'Rose sharply' is the precise Task 1 phrase." },
      { type: "choose", prompt: "Pick the Band 8 word", question: "Fast food can be ____ to health. (bad)", options: ["detrimental", "bad", "not good"], answer: "detrimental", why: "'Detrimental to' means causing harm to." },
      { type: "choose", prompt: "Pick the Band 8 word", question: "Many people ____ that exams are unfair. (think)", options: ["argue", "think", "say"], answer: "argue", why: "'Argue' shows a reasoned opinion." },
      { type: "choose", prompt: "Pick the Band 8 word", question: "Smartphones have ____ the way we communicate. (changed a lot)", options: ["transformed", "changed a lot", "made different"], answer: "transformed", why: "'Transformed' means changed completely." },
      { type: "fix", wrong: "Cities have a lot of bad things like noise.", right: "Cities have drawbacks such as noise.", why: "'Drawbacks such as' is more precise than 'bad things like'." },
      { type: "fix", wrong: "This is a very important thing for society.", right: "This is a crucial issue for society.", why: "'Crucial issue' replaces 'very important thing'." },
      { type: "match", prompt: "Match the plain word with a stronger one", pairs: [["very big", "enormous"], ["very bad", "dreadful"], ["very important", "vital"], ["very tired", "exhausted"]] },
      { type: "match", prompt: "Match the verb with its precise meaning", pairs: [["soar", "rise very fast"], ["plummet", "fall very fast"], ["fluctuate", "go up and down"], ["stabilise", "stop changing"]] },
    ],
  },
  {
    id: "synonyms",
    name: "Paraphrasing without repeating",
    category: "vocabulary",
    match: /repetition|paraphras|synonym|vocabulary$/,
    teach: {
      explain: "Repeating the same word costs Lexical Resource marks. Use a synonym, a different word form, or a pronoun to refer back.",
      examples: [
        { wrong: "Technology is important. Technology helps students.", right: "Technology is important. It helps students." },
        { wrong: "Many people like sport because sport is fun.", right: "Many people enjoy sport because it is entertaining." },
      ],
      tip: "Keep 2 or 3 synonyms ready for each topic word: children / young people / the younger generation.",
      trap: "Some 'synonyms' change the meaning. 'Cheap' and 'affordable' differ in tone.",
    },
    reteach: {
      explain: "Paraphrase in three ways: swap a word (rise → increase), change the word form (popular → popularity), or change the structure (people buy more → there is higher demand).",
      examples: [
        { wrong: "The use of cars is increasing. The increase is fast.", right: "Car use is increasing rapidly." },
        { wrong: "Education is good. Good education gives good jobs.", right: "Education matters because it leads to better careers." },
      ],
      tip: "Before you write a word twice, ask: can I use 'it', 'this' or a synonym?",
    },
    items: [
      { type: "match", prompt: "Match the synonyms", pairs: [["children", "young people"], ["increase", "rise"], ["important", "significant"], ["problem", "issue"]] },
      { type: "match", prompt: "Match the synonyms", pairs: [["help", "assist"], ["show", "illustrate"], ["get", "obtain"], ["need", "require"]] },
      { type: "match", prompt: "Match the synonyms", pairs: [["old people", "the elderly"], ["job", "occupation"], ["town", "urban area"], ["money", "funding"]] },
      { type: "choose", prompt: "Which paraphrase keeps the meaning?", question: "Original: \"More people are moving to cities.\"", options: ["Urbanisation is increasing.", "Cities are getting smaller.", "People dislike the countryside."], answer: "Urbanisation is increasing.", why: "'Urbanisation' means people moving to cities." },
      { type: "choose", prompt: "Which paraphrase keeps the meaning?", question: "Original: \"Students should not have to pay for university.\"", options: ["Higher education should be free.", "University is too difficult.", "Students should pay less tax."], answer: "Higher education should be free.", why: "Same idea, new words." },
      { type: "fix", wrong: "Pollution is bad. Pollution causes disease.", right: "Pollution is harmful because it causes disease.", why: "Use 'it' instead of repeating 'pollution'." },
      { type: "choose", prompt: "Pick the best synonym", question: "The graph shows a ____ in sales. (fall)", options: ["decline", "fail", "drop out"], answer: "decline", why: "'Decline' means a fall in amount." },
      { type: "say", text: "In my view, the younger generation relies heavily on technology.", tip: "Stress 'younger', 'relies' and 'technology'." },
    ],
  },
  {
    id: "collocations",
    name: "Natural word partners",
    category: "vocabulary",
    match: /collocation/,
    teach: {
      explain: "Some words naturally go together: 'make a decision', 'heavy traffic', 'take a risk'. The wrong partner sounds unnatural even if the meaning is clear.",
      examples: [
        { wrong: "We must do a decision.", right: "We must make a decision." },
        { wrong: "There is strong traffic in the city.", right: "There is heavy traffic in the city." },
      ],
      tip: "Learn word partners as one chunk, like a single word.",
    },
    reteach: {
      explain: "'Make' is for creating something (a decision, progress, an effort). 'Do' is for tasks and activities (homework, research, damage).",
      examples: [
        { wrong: "Students should make more exercise.", right: "Students should do more exercise." },
        { wrong: "Scientists made a lot of research.", right: "Scientists did a lot of research." },
      ],
      tip: "Make = produce. Do = carry out.",
    },
    items: [
      { type: "fix", wrong: "Governments should do more efforts.", right: "Governments should make more efforts.", why: "We say 'make an effort'." },
      { type: "fix", wrong: "He did a big mistake.", right: "He made a big mistake.", why: "We say 'make a mistake'." },
      { type: "fix", wrong: "There was strong rain all night.", right: "There was heavy rain all night.", why: "We say 'heavy rain'." },
      { type: "fix", wrong: "Smoking can make damage to your lungs.", right: "Smoking can do damage to your lungs.", why: "We say 'do damage'." },
      { type: "match", prompt: "Match the word partners", pairs: [["make", "progress"], ["take", "a risk"], ["pay", "attention"], ["raise", "awareness"]] },
      { type: "match", prompt: "Match the word partners", pairs: [["heavy", "traffic"], ["high", "standard of living"], ["strong", "evidence"], ["vast", "majority"]] },
      { type: "choose", prompt: "Fill the gap", question: "Schools should ____ awareness of mental health.", options: ["raise", "rise", "make"], answer: "raise", why: "We 'raise awareness'." },
      { type: "choose", prompt: "Fill the gap", question: "Workers need to ____ a balance between work and family.", options: ["strike", "hit", "do"], answer: "strike", why: "We 'strike a balance'." },
    ],
  },
  {
    id: "cohesion",
    name: "Linking ideas clearly",
    category: "wording",
    match: /cohesion|paragraph|linking|complex_sentences/,
    teach: {
      explain: "Linkers show how ideas connect: contrast (however, although), result (therefore, as a result), addition (moreover, in addition), example (for instance).",
      examples: [
        { wrong: "Cars are useful. But, they pollute.", right: "Cars are useful. However, they pollute." },
        { wrong: "Although it is cheap, but it is slow.", right: "Although it is cheap, it is slow." },
      ],
      tip: "Use one linker per idea link. Too many sound mechanical.",
      trap: "Never use 'although' and 'but' together.",
    },
    reteach: {
      explain: "Pick the linker by meaning, not by sound. Ask: is the next idea opposite, a result, extra, or an example?",
      examples: [
        { wrong: "Prices rose. Moreover, fewer people bought cars.", right: "Prices rose. As a result, fewer people bought cars." },
        { wrong: "It is healthy. However, it is cheap.", right: "It is healthy. Moreover, it is cheap." },
      ],
      tip: "Opposite: however. Result: therefore. Extra: moreover.",
    },
    items: [
      { type: "choose", prompt: "Pick the right linker", question: "Public transport is cheap. ____, it is often crowded.", options: ["However", "Therefore", "For instance"], answer: "However", why: "The second idea contrasts with the first." },
      { type: "choose", prompt: "Pick the right linker", question: "Fuel prices doubled. ____, many people switched to buses.", options: ["As a result", "Moreover", "Although"], answer: "As a result", why: "The second idea is a result." },
      { type: "choose", prompt: "Pick the right linker", question: "Exercise improves health. ____, it reduces stress.", options: ["In addition", "However", "Instead"], answer: "In addition", why: "It adds another benefit." },
      { type: "choose", prompt: "Pick the right linker", question: "Some jobs can be done from home, ____ software development.", options: ["for example", "therefore", "despite"], answer: "for example", why: "It introduces an example." },
      { type: "fix", wrong: "Although the city is expensive, but it offers many jobs.", right: "Although the city is expensive, it offers many jobs.", why: "Don't use 'although' with 'but'." },
      { type: "fix", wrong: "Despite it was raining, we went out.", right: "Although it was raining, we went out.", why: "'Despite' is followed by a noun; use 'although' before a clause." },
      { type: "fix", wrong: "The plan is cheap. Therefore, it is very slow.", right: "The plan is cheap. However, it is very slow.", why: "Slow is the opposite of the good point, so use a contrast linker." },
      { type: "match", prompt: "Match the linker with its job", pairs: [["however", "contrast"], ["therefore", "result"], ["moreover", "addition"], ["for instance", "example"]] },
    ],
  },
  {
    id: "spelling",
    name: "Spelling common IELTS words",
    category: "wording",
    match: /writing_spelling|^spelling$/,
    teach: {
      explain: "Spelling mistakes lower your Lexical Resource score and lose marks in Listening and Reading. A few words cause most of them.",
      examples: [
        { wrong: "The goverment is responsable.", right: "The government is responsible." },
        { wrong: "It is neccessary to recieve help.", right: "It is necessary to receive help." },
      ],
      tip: "'I before E, except after C': receive, believe.",
    },
    reteach: {
      explain: "Break long words into parts you can hear: gov-ern-ment, en-vi-ron-ment, ac-com-mo-da-tion.",
      examples: [
        { wrong: "The enviroment needs protection.", right: "The environment needs protection." },
        { wrong: "We need more acommodation.", right: "We need more accommodation." },
      ],
      tip: "Accommodation has double C and double M.",
    },
    items: [
      { type: "choose", prompt: "Pick the correct spelling", options: ["environment", "enviroment", "envirnoment"], answer: "environment", why: "en-vi-RON-ment." },
      { type: "choose", prompt: "Pick the correct spelling", options: ["accommodation", "accomodation", "acommodation"], answer: "accommodation", why: "Double C, double M." },
      { type: "choose", prompt: "Pick the correct spelling", options: ["necessary", "neccessary", "necesary"], answer: "necessary", why: "One C, double S." },
      { type: "choose", prompt: "Pick the correct spelling", options: ["government", "goverment", "govenment"], answer: "government", why: "gov-ERN-ment." },
      { type: "choose", prompt: "Pick the correct spelling", options: ["receive", "recieve", "receeve"], answer: "receive", why: "E before I after C." },
      { type: "choose", prompt: "Pick the correct spelling", options: ["beginning", "begining", "beggining"], answer: "beginning", why: "Double N." },
      { type: "listen", text: "Wednesday", question: "Pick the word you hear", options: ["Wednesday", "Wensday", "Wednsday"], answer: "Wednesday", why: "The first D is silent." },
      { type: "listen", text: "February", question: "Pick the word you hear", options: ["February", "Febuary", "Februery"], answer: "February", why: "Feb-RU-ary: don't drop the R." },
    ],
  },
  {
    id: "fluency",
    name: "Speaking smoothly, without fillers",
    category: "fluency",
    match: /filler|fluency|hesitation/,
    teach: {
      explain: "Fillers like 'um', 'like' and 'you know' make you sound unsure. A short silent pause sounds calm and confident.",
      examples: [
        { wrong: "Um, I think, like, it's good.", right: "I'd say it's a great idea." },
        { wrong: "You know, my city is, uh, big.", right: "My city is quite large and busy." },
      ],
      tip: "Use a thinking phrase instead: 'That's an interesting question…', 'Let me think…'.",
    },
    reteach: {
      explain: "Plan the first five words before you speak. Start with your answer, then add one reason and one example.",
      examples: [
        { wrong: "So, basically, um, I like reading.", right: "I really enjoy reading, especially novels." },
        { wrong: "Like, I go there, um, every week.", right: "I go there almost every week." },
      ],
      tip: "Answer, reason, example. No warm-up words needed.",
    },
    items: [
      { type: "say", text: "That's an interesting question. I'd say the main reason is cost.", tip: "Pause after 'question' instead of saying 'um'." },
      { type: "say", text: "I really enjoy cooking, especially for my family.", tip: "Say it in one smooth breath." },
      { type: "say", text: "Let me think. I suppose the biggest change is technology.", tip: "Keep 'Let me think' short and calm." },
      { type: "fix", wrong: "Um, I think, like, the city is good.", right: "I think the city is a great place to live.", why: "Drop the fillers and give a clear point." },
      { type: "choose", prompt: "Which answer sounds more fluent?", question: "Examiner: Do you like your hometown?", options: ["Yes, I do. It's peaceful and the people are friendly.", "Um, yes, like, I think, you know, it's good."], answer: "Yes, I do. It's peaceful and the people are friendly.", why: "A direct answer plus a reason." },
      { type: "choose", prompt: "Pick a natural thinking phrase", question: "You need a moment to think. What do you say?", options: ["That's a good question.", "Um, um, um.", "I don't know."], answer: "That's a good question.", why: "It buys time and sounds natural." },
      { type: "say", text: "To be honest, I've never thought about it, but I'd say yes.", tip: "Link 'To be honest' and 'I've never' smoothly." },
    ],
  },
  {
    id: "pronunciation",
    name: "Clear sounds and word stress",
    category: "pronunciation",
    match: /pronunciation|stress|sound/,
    teach: {
      explain: "Examiners score how easy you are to understand. Two things matter most: stressing the right syllable and keeping similar sounds apart (ship / sheep, think / sink).",
      examples: [
        { wrong: "en-vi-RON-ment said as EN-vi-ron-ment", right: "en-VI-ron-ment" },
        { wrong: "'I sink so' for 'I think so'", right: "I think so (tongue between teeth)" },
      ],
      tip: "Listen first, then copy the rhythm, not just the letters.",
    },
    reteach: {
      explain: "Say the word slowly, clap on the strong syllable, then speed up. For 'th', put your tongue lightly between your teeth and blow.",
      examples: [
        { wrong: "pho-to-GRAPH-er", right: "pho-TOG-ra-pher" },
        { wrong: "'ship' and 'sheep' sounding the same", right: "ship (short i) vs sheep (long ee)" },
      ],
      tip: "Long sounds take longer: sheep, leave, food.",
    },
    items: [
      { type: "listen", text: "sheep", question: "Which word do you hear?", options: ["sheep", "ship"], answer: "sheep", why: "Long 'ee' sound." },
      { type: "listen", text: "think", question: "Which word do you hear?", options: ["think", "sink"], answer: "think", why: "'th' with the tongue between the teeth." },
      { type: "listen", text: "live", question: "Which word do you hear?", options: ["live", "leave"], answer: "live", why: "Short 'i' sound." },
      { type: "listen", text: "fifteen", question: "Which number do you hear?", options: ["15", "50"], answer: "15", why: "fif-TEEN: stress at the end." },
      { type: "listen", text: "walk", question: "Which word do you hear?", options: ["walk", "work"], answer: "walk", why: "'walk' has no R sound and a silent L." },
      { type: "say", text: "environment", tip: "Stress the second syllable: en-VI-ron-ment." },
      { type: "say", text: "photographer", tip: "Stress the second syllable: pho-TOG-ra-pher." },
      { type: "say", text: "I think three things matter.", tip: "Tongue between your teeth for 'think' and 'three'." },
      { type: "say", text: "comfortable", tip: "Say it in three parts: COMF-ta-ble." },
      { type: "choose", prompt: "Where is the stress?", question: "economy", options: ["e-CON-o-my", "EC-o-no-my", "e-co-NO-my"], answer: "e-CON-o-my", why: "But 'eco-NOM-ic' moves the stress." },
    ],
  },
  {
    id: "tfng",
    name: "TRUE, FALSE or NOT GIVEN",
    category: "reading",
    match: /true_false|yes_no|not_given/,
    teach: {
      explain: "TRUE: the passage says the same thing in other words. FALSE: the passage says the opposite. NOT GIVEN: the passage doesn't say it either way.",
      examples: [
        { wrong: "Passage: 'Most visitors arrive by train.' Statement: 'Visitors dislike buses.' → FALSE", right: "NOT GIVEN: buses are never mentioned." },
        { wrong: "Passage: 'The bridge opened in 1990.' Statement: 'It opened before 1985.' → NOT GIVEN", right: "FALSE: 1990 contradicts 'before 1985'." },
      ],
      tip: "Only use what the passage says. Your own knowledge doesn't count.",
      trap: "If you have to guess or assume, the answer is NOT GIVEN.",
    },
    reteach: {
      explain: "Ask two questions. 1) Does the passage talk about this exact point? If no: NOT GIVEN. 2) If yes, does it agree (TRUE) or clash (FALSE)?",
      examples: [
        { wrong: "Passage: 'Sales rose slightly.' Statement: 'Sales rose sharply.' → TRUE", right: "FALSE: 'slightly' clashes with 'sharply'." },
        { wrong: "Passage: 'The museum is free.' Statement: 'The museum is popular.' → TRUE", right: "NOT GIVEN: popularity isn't mentioned." },
      ],
      tip: "Watch the small words: all, some, only, always, slightly.",
    },
    items: [
      { type: "choose", prompt: "TRUE, FALSE or NOT GIVEN?", question: "Passage: The library opens at 8 a.m. on weekdays and at 10 a.m. on Saturdays.\n\nStatement: The library opens later on Saturdays.", options: ["TRUE", "FALSE", "NOT GIVEN"], answer: "TRUE", why: "10 a.m. is later than 8 a.m." },
      { type: "choose", prompt: "TRUE, FALSE or NOT GIVEN?", question: "Passage: The new park was built on land that used to be a car factory.\n\nStatement: The factory closed because of pollution.", options: ["TRUE", "FALSE", "NOT GIVEN"], answer: "NOT GIVEN", why: "The reason it closed isn't given." },
      { type: "choose", prompt: "TRUE, FALSE or NOT GIVEN?", question: "Passage: The evening course was the least popular option; only a few students chose it.\n\nStatement: The evening course was the most popular option.", options: ["TRUE", "FALSE", "NOT GIVEN"], answer: "FALSE", why: "'Least popular' contradicts 'most popular'." },
      { type: "choose", prompt: "TRUE, FALSE or NOT GIVEN?", question: "Passage: Bees visit flowers mainly in the morning, when nectar levels are highest.\n\nStatement: Nectar levels peak in the morning.", options: ["TRUE", "FALSE", "NOT GIVEN"], answer: "TRUE", why: "'Highest' = 'peak'." },
      { type: "choose", prompt: "TRUE, FALSE or NOT GIVEN?", question: "Passage: The ship was carrying tea and silk when it sank in 1872.\n\nStatement: Everyone on board survived.", options: ["TRUE", "FALSE", "NOT GIVEN"], answer: "NOT GIVEN", why: "Survivors aren't mentioned." },
      { type: "choose", prompt: "TRUE, FALSE or NOT GIVEN?", question: "Passage: Unlike its competitors, the company has never advertised on television.\n\nStatement: The company has run TV adverts.", options: ["TRUE", "FALSE", "NOT GIVEN"], answer: "FALSE", why: "'Never advertised on television' clashes." },
      { type: "choose", prompt: "TRUE, FALSE or NOT GIVEN?", question: "Passage: Most of the town's workers commute by bicycle.\n\nStatement: Cycling is the most common way to get to work in the town.", options: ["TRUE", "FALSE", "NOT GIVEN"], answer: "TRUE", why: "'Most workers' = 'most common way'." },
      { type: "choose", prompt: "TRUE, FALSE or NOT GIVEN?", question: "Passage: The festival, first held in 2001, attracts visitors from several countries.\n\nStatement: The festival is held every year.", options: ["TRUE", "FALSE", "NOT GIVEN"], answer: "NOT GIVEN", why: "How often it's held isn't stated." },
    ],
  },
  {
    id: "listening_detail",
    name: "Numbers, names and spelling in Listening",
    category: "listening",
    match: /number|time|spelling_names|form_completion|map|detail_listening|note_completion/,
    teach: {
      explain: "Listening forms test exact details: numbers, times, spelled names and dates. One wrong letter or digit loses the mark.",
      examples: [
        { wrong: "Hearing 'fifty' and writing 15", right: "fif-TY (stress at the start) = 50; fif-TEEN = 15" },
        { wrong: "Writing the first answer the speaker says", right: "Waiting: speakers often correct themselves ('no, sorry, Tuesday')." },
      ],
      tip: "Listen for the stress: -TEEN numbers stress the end, -TY numbers the start.",
      trap: "Watch for corrections: 'Actually…', 'Sorry, I mean…'.",
    },
    reteach: {
      explain: "Before the audio, read the gap and predict the type: a number, a name, a day? Then you know exactly what to listen for.",
      examples: [
        { wrong: "Gap: 'Room ____' Expecting a word", right: "Expect a number or letter-number like B12" },
        { wrong: "Hearing 'double three' and writing 3", right: "'Double three' = 33" },
      ],
      tip: "'Double' means the digit is repeated; 'oh' often means zero.",
    },
    items: [
      { type: "listen", text: "The tour starts at a quarter to three.", question: "What time does the tour start?", options: ["2:45", "3:15", "3:45"], answer: "2:45", why: "'A quarter to three' = 2:45." },
      { type: "listen", text: "My phone number is oh seven seven, double four, nine one.", question: "Pick the number you hear", options: ["077 4491", "077 491", "07 4491"], answer: "077 4491", why: "'Double four' = 44, 'oh' = 0." },
      { type: "listen", text: "It costs thirty pounds per person.", question: "How much does it cost?", options: ["£30", "£13", "£33"], answer: "£30", why: "THIR-ty, stress at the start." },
      { type: "listen", text: "The meeting is on the fourteenth. Sorry, I mean the fifteenth.", question: "What date is the meeting?", options: ["15th", "14th", "50th"], answer: "15th", why: "The speaker corrected the date." },
      { type: "listen", text: "My surname is Hartley. That's H, A, R, T, L, E, Y.", question: "How is the name spelled?", options: ["Hartley", "Hartly", "Heartley"], answer: "Hartley", why: "Listen to each letter." },
      { type: "listen", text: "The class is in room B nineteen.", question: "Which room?", options: ["B19", "B90", "D19"], answer: "B19", why: "nine-TEEN = 19." },
      { type: "listen", text: "We'll meet on Thursday, not Tuesday.", question: "Which day?", options: ["Thursday", "Tuesday"], answer: "Thursday", why: "'Not Tuesday' rules it out." },
      { type: "listen", text: "The flight leaves at seventeen forty.", question: "What time does the flight leave?", options: ["17:40", "17:14", "7:40"], answer: "17:40", why: "'Seventeen forty' = 17:40." },
    ],
  },
  {
    id: "paraphrase_reading",
    name: "Spotting paraphrases in questions",
    category: "reading",
    match: /detail|scanning|sentence_completion|summary|inference|matching|heading|main_idea/,
    teach: {
      explain: "IELTS questions rarely copy the passage. They paraphrase it. Find the answer by matching meaning, not identical words.",
      examples: [
        { wrong: "Looking for the word 'expensive' only", right: "Also look for 'costly', 'high price', 'not cheap'" },
        { wrong: "Choosing an option because it repeats a word from the text", right: "Choosing the option that means the same as the text" },
      ],
      tip: "Underline the key idea in the question, then think of 2 other ways to say it.",
      trap: "An option that repeats the passage's exact words is often the trap.",
    },
    reteach: {
      explain: "Read the question, predict synonyms, then scan for those ideas. When you find them, read the whole sentence before answering.",
      examples: [
        { wrong: "Q: 'Why did numbers fall?' Scanning for 'fall' only", right: "Scan for 'decline', 'drop', 'fewer'" },
        { wrong: "Q: 'the main benefit' Picking the first benefit you see", right: "Look for 'most importantly', 'above all'" },
      ],
      tip: "Meaning first, words second.",
    },
    items: [
      { type: "match", prompt: "Match the passage words with the question words", pairs: [["costly", "expensive"], ["decline", "fall"], ["elderly", "old people"], ["obtain", "get"]] },
      { type: "match", prompt: "Match the paraphrases", pairs: [["approximately", "about"], ["commence", "start"], ["purchase", "buy"], ["sufficient", "enough"]] },
      { type: "choose", prompt: "Which sentence answers the question?", question: "Question: Why did fewer tourists visit in 2020?\n\nPick the sentence from the passage that answers it.", options: ["Travel restrictions sharply reduced visitor numbers that year.", "Tourists in 2020 enjoyed the beaches.", "The tourist office opened in 2020."], answer: "Travel restrictions sharply reduced visitor numbers that year.", why: "'Reduced visitor numbers' = 'fewer tourists'." },
      { type: "choose", prompt: "Pick the matching heading", question: "Paragraph: Solar panels were once too expensive for most homes. Today, prices have fallen by over 80%, and many families can afford them.", options: ["Solar power becomes affordable", "How solar panels work", "Problems with solar energy"], answer: "Solar power becomes affordable", why: "The main idea is falling cost." },
      { type: "choose", prompt: "Complete the sentence", question: "Passage: The team worked for nearly a decade before the vaccine was approved.\n\nThe vaccine took almost ____ years to approve.", options: ["ten", "five", "twenty"], answer: "ten", why: "'A decade' is ten years." },
      { type: "choose", prompt: "What does the writer imply?", question: "Passage: Despite repeated warnings, the council did not repair the bridge until it collapsed.", options: ["The council ignored the danger.", "The bridge was new.", "Nobody knew about the problem."], answer: "The council ignored the danger.", why: "'Despite repeated warnings' implies they were told but didn't act." },
    ],
  },
  {
    id: "ideas",
    name: "Answering the question fully",
    category: "ideas",
    match: /task_response|overview|answer_development|development/,
    teach: {
      explain: "High bands answer every part of the question and support each idea: point, explanation, example. In Task 1, add an overview of the main trends.",
      examples: [
        { wrong: "I agree. Technology is good.", right: "I agree, because technology saves time: online banking, for example, takes minutes." },
        { wrong: "Task 1 with only numbers", right: "Overall, car use rose while bus use fell." },
      ],
      tip: "Point, why, example. Three steps for every main idea.",
    },
    reteach: {
      explain: "Read the question twice and underline each part. 'Discuss both views and give your opinion' has three parts: view A, view B, your view.",
      examples: [
        { wrong: "Writing only about advantages when asked for both", right: "One paragraph for advantages, one for disadvantages" },
        { wrong: "Ending without your opinion", right: "In my view, the benefits outweigh the drawbacks." },
      ],
      tip: "Count the question parts. Each needs its own paragraph.",
    },
    items: [
      { type: "choose", prompt: "Pick the best Task 1 overview", question: "A chart shows car use going from 40% to 65% between 2000 and 2020, while bus use fell from 35% to 20% and bike use from 25% to 15%.", options: ["Overall, car use rose steadily, while bus and bike use declined.", "In 2000, 40% used cars.", "I think cars are bad for the environment."], answer: "Overall, car use rose steadily, while bus and bike use declined.", why: "An overview sums up the main trends without numbers." },
      { type: "choose", prompt: "Which sentence develops the idea best?", question: "Idea: Working from home saves time.", options: ["Without a daily commute, employees can gain up to two hours a day.", "Working from home is very good.", "Many people work from home."], answer: "Without a daily commute, employees can gain up to two hours a day.", why: "It explains why, with a specific detail." },
      { type: "choose", prompt: "How many parts does this question have?", question: "Some people think university should be free. Discuss both views and give your opinion.", options: ["Three", "Two", "One"], answer: "Three", why: "View one, view two, your opinion." },
      { type: "choose", prompt: "Pick the best topic sentence", question: "Paragraph about the benefits of public transport.", options: ["One major benefit of public transport is that it reduces traffic.", "Buses are blue in my city.", "Public transport exists in many countries."], answer: "One major benefit of public transport is that it reduces traffic.", why: "It states the paragraph's main point." },
      { type: "choose", prompt: "Which Speaking answer is better developed?", question: "Examiner: Do you prefer mornings or evenings?", options: ["Mornings, definitely. My mind is clearer, so I do my hardest work before lunch.", "Mornings.", "I like both, I think."], answer: "Mornings, definitely. My mind is clearer, so I do my hardest work before lunch.", why: "Answer, reason, detail." },
      { type: "choose", prompt: "Pick the best example", question: "Point: Technology has improved healthcare.", options: ["For instance, doctors can now monitor patients' heart rates remotely.", "For instance, technology is everywhere.", "For instance, I like my phone."], answer: "For instance, doctors can now monitor patients' heart rates remotely.", why: "It's specific and supports the point." },
    ],
  },
];

const FALLBACK_BY_MODULE: Record<string, string> = { writing: "sva", speaking: "fluency", reading: "paraphrase_reading", listening: "listening_detail" };

/** The concept for a weakness tag, else the module's default. */
export function conceptFor(tag: string | null | undefined, module: string): Concept {
  const t = (tag ?? "").toLowerCase();
  const hit = t ? CONCEPTS.find((c) => c.match.test(t)) : undefined;
  return hit ?? CONCEPTS.find((c) => c.id === FALLBACK_BY_MODULE[module]) ?? CONCEPTS[0];
}

export function conceptById(id: string): Concept | undefined {
  return CONCEPTS.find((c) => c.id === id);
}
