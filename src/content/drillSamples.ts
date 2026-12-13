import type { VaultCard } from "@/lib/drills/types";

/**
 * Sample Mistake Vault cards: shown until a student has real mistakes saved, so the Vault
 * and Fix-it drills can be tried straight away.
 */
export const SAMPLE_VAULT_CARDS: (VaultCard & { repetitions: number; sample: true })[] = [
  { id: "sample-1", module: "writing", item_type: "grammar", original_text: "People who lives in cities has more stress.", corrected_text: "People who live in cities have more stress.", explanation: "'People' is plural, so the verbs are 'live' and 'have', not 'lives' and 'has'.", skill_tag: "subject_verb_agreement", repetitions: 0, sample: true },
  { id: "sample-2", module: "writing", item_type: "vocabulary", original_text: "This is a very big problem in nowadays society.", corrected_text: "This is a pressing problem in modern society.", explanation: "'Nowadays' is an adverb and can't describe a noun. 'Pressing' is a stronger word than 'very big'.", skill_tag: "word_choice", repetitions: 1, sample: true },
  { id: "sample-3", module: "speaking", item_type: "fluency", original_text: "Um, I think, like, the city is, uh, good.", corrected_text: "I'd say the city is a great place to live.", explanation: "Replace fillers with a short pause, then give your point straight away.", skill_tag: "filler_words", repetitions: 0, sample: true },
  { id: "sample-4", module: "reading", item_type: "vocabulary", original_text: "Narrow streets stay cool all day.\nYour answer: TRUE", corrected_text: "FALSE", explanation: "The passage says they are cool in the morning but trap heat in the evening. 'All day' contradicts it.", skill_tag: "true_false_not_given", repetitions: 2, sample: true },
  { id: "sample-5", module: "writing", item_type: "grammar", original_text: "The number of students have increased since 2010.", corrected_text: "The number of students has increased since 2010.", explanation: "'The number of' takes a singular verb: 'has increased'.", skill_tag: "subject_verb_agreement", repetitions: 0, sample: true },
  { id: "sample-6", module: "writing", item_type: "grammar", original_text: "Government should invest on public transport.", corrected_text: "The government should invest in public transport.", explanation: "We say 'invest in', and 'the government' needs an article.", skill_tag: "articles_prepositions", repetitions: 0, sample: true },
];
