// STARTER LIST - team must review before use.

// Cues used by Check B (cues.ts / meaningFlags.ts) and rule tables used by
// extractors so no word lists are hard-coded inside engine logic (C6).

export const NEGATION_CUES: string[] = [
  "do not",
  "doesn't",
  "does not",
  "don't",
  "without",
  "exclude",
  "never",
  "avoid",
  "skip",
  "nahi",
  "bina",
  "not",
  "no"
];

// Prefix cues directly before a feature/deliverable that form an exclusion.
export const EXCLUSION_PREFIX_CUES: string[] = [
  "no need for",
  "do not need",
  "don't need",
  "without a",
  "without an",
  "without",
  "exclude",
  "skip",
  "no"
];

// Suffix cues directly after a feature/deliverable that confirm an exclusion.
export const EXCLUSION_SUFFIX_CUES: string[] = [
  "is not required",
  "is not needed",
  "isn't required",
  "isn't needed",
  "not required",
  "not needed",
  "required not",
  "needed"
];

export const CONDITIONAL_CUES: string[] = [
  "if budget allows",
  "second phase",
  "if possible",
  "in future",
  "we'll see",
  "not sure",
  "depending",
  "eventually",
  "phase 2",
  "in case",
  "depending on",
  "depends on",
  "depends",
  "perhaps",
  "possibly",
  "optional",
  "unless",
  "maybe",
  "might",
  "later",
  "could",
  "if"
];

export const CONTRAST_CUES: string[] = [
  "on second thought",
  "scratch that",
  "ignore that",
  "although",
  "actually",
  "instead",
  "however",
  "except",
  "rather",
  "though",
  "but"
];

// Multi-word pronoun references that always point outside the clause.
export const UNRESOLVED_PRONOUN_PHRASES: string[] = [
  "like last time",
  "the second one",
  "the first one",
  "as we talked",
  "as discussed",
  "the second",
  "the first",
  "the above",
  "that one",
  "this one",
  "as usual",
  "same as"
];

// Single-word pronouns resolved against the same clause or a prior sentence.
export const STANDALONE_PRONOUNS: string[] = [
  "those",
  "these",
  "they",
  "them",
  "this",
  "that",
  "it"
];

export const RELATIVE_DATE_PHRASES: string[] = [
  "end of the month",
  "end of month",
  "end of the week",
  "end of week",
  "before diwali",
  "after diwali",
  "next thursday",
  "next wednesday",
  "next saturday",
  "next tuesday",
  "next friday",
  "next monday",
  "next sunday",
  "this weekend",
  "next month",
  "next week",
  "next year",
  "this month",
  "this week",
  "by diwali",
  "tomorrow",
  "tonight",
  "today",
  "eom",
  "eow"
];

export const NUMBER_WORDS: Record<string, number> = {
  single: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20
};

export const MONTH_NAMES: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sept: 9,
  sep: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12
};

export const CURRENCY_PREFIX_SYMBOLS: string[] = ["$", "₹", "£", "€"];

export const CURRENCY_CODES: string[] = [
  "usd",
  "inr",
  "eur",
  "gbp",
  "rs.",
  "rs",
  "dollars",
  "dollar",
  "rupees",
  "rupee",
  "pounds",
  "pound",
  "euros",
  "euro"
];

export const BUDGET_LOW_WORDS: string[] = [
  "budget is low",
  "low budget",
  "tight budget",
  "small budget"
];

export const EXPLICIT_STYLE_TERMS: string[] = ["minimal"];

export const NAMED_STYLE_COLOURS: string[] = [
  "navy",
  "blue",
  "red",
  "green",
  "black",
  "white",
  "grey",
  "gray",
  "yellow",
  "orange",
  "purple",
  "pink",
  "teal",
  "gold",
  "beige",
  "brown",
  "maroon",
  "indigo"
];

export const STYLE_REFERENCE_PREFIXES: string[] = [
  "similar to",
  "inspired by",
  "style like",
  "look like",
  "looks like",
  "like"
];

export const EXPLICIT_PAGE_NAMES: string[] = [
  "privacy policy",
  "terms of service",
  "terms and conditions",
  "contact us",
  "about us",
  "testimonials",
  "portfolio",
  "services",
  "products",
  "pricing",
  "contact",
  "gallery",
  "about",
  "home",
  "faqs",
  "faq",
  "team"
];

export const CONTENT_ACTORS_CLIENT: string[] = [
  "we will",
  "we'll",
  "i will",
  "i'll",
  "client will"
];

export const CONTENT_ACTORS_DEVELOPER: string[] = [
  "you will",
  "you'll",
  "you write",
  "you provide",
  "developer will"
];

export const CONTENT_SUPPLY_VERBS: string[] = [
  "provide",
  "supply",
  "send",
  "share",
  "give",
  "write",
  "deliver"
];

export const CONTENT_ASSET_NOUNS: string[] = [
  "copywriting",
  "copy",
  "content",
  "text",
  "images",
  "photos",
  "pictures",
  "assets",
  "logo"
];

export const REVISION_NOUNS: string[] = [
  "rounds of revisions",
  "round of revisions",
  "rounds of changes",
  "round of changes",
  "revisions",
  "revision",
  "rounds",
  "round"
];

export const DONE_PHRASES: string[] = [
  "acceptance criteria",
  "sign off after",
  "sign off when",
  "completed when",
  "finished when",
  "approved when",
  "approved by",
  "done when",
  "complete when",
  "sign-off",
  "sign off"
];

export const VALIDATION_MESSAGES = {
  empty: "Paste a client request to begin.",
  tooShort: "That looks too short to analyse. Paste the full request (at least 3 words).",
  tooLong: "That is too long (limit 20,000 characters). Please shorten it. Nothing was cut off.",
  replyEmpty: "Paste the client's reply text above, then press Check reply.",
  replyTooLong: "That reply is too long (limit 20,000 characters). Please shorten it. Nothing was cut off.",
  messageEmpty: "Paste a follow-up client message above, then press Check message.",
  messageTooLong: "That message is too long (limit 20,000 characters). Please shorten it. Nothing was cut off."
} as const;

export const NOTICE_MESSAGES = {
  multipleDeliverables:
    "Several deliverables detected. Check which one this request is mainly about.",
  nonWebsiteDeliverable:
    "Only website-type deliverables are fully supported. Non-website items need manual review.",
  fewKnownTerms:
    "Few known terms were found. This tool works best on English requests."
} as const;
