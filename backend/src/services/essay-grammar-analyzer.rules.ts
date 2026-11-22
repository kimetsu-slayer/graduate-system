/**
 * Pure deterministic linguistic, grammar, spelling, punctuation, and style
 * analyzer for Entrance Examination Essays (`ESSAY-GRAMMAR-1`).
 *
 * Design invariants:
 * - Zero external dependencies; executes synchronously (< 15 ms).
 * - Produces exact quantitative writing metrics (word/sentence/paragraph counts,
 *   lexical diversity, readability, and weighted mechanics score).
 * - Reports span-grounded issues with exact UTF-16 character offsets into the
 *   verbatim applicant response text.
 * - Assistive only: never computes or recommends a numerical essayScore or
 *   PASS/FAIL verdict.
 */

export type EssayGrammarCategory =
  | "GRAMMAR"
  | "SPELLING"
  | "PUNCTUATION"
  | "STYLE";

export type EssayGrammarSeverity = "ERROR" | "WARNING" | "INFO";

export interface EssayGrammarIssue {
  id: string;
  category: EssayGrammarCategory;
  severity: EssayGrammarSeverity;
  ruleId: string;
  originalText: string;
  suggestion: string;
  explanation: string;
  offset: number;
  length: number;
  source: "rule" | "llm";
}

export interface EssayGrammarMetrics {
  wordCount: number;
  sentenceCount: number;
  paragraphCount: number;
  characterCount: number;
  avgWordsPerSentence: number;
  uniqueWordCount: number;
  lexicalDiversity: number;
  readabilityScore: number;
  readabilityLabel: string;
  mechanicsScore: number;
  issueCount: number;
  categoryCounts: Record<EssayGrammarCategory, number>;
}

export interface EssayWritingInsight {
  grammarSummary: string;
  coherenceAndRelevance: string;
}

export interface EssayGrammarAnalysis {
  applicationId: string;
  mode: "llm" | "local-grammar";
  analyzedAt: string;
  responseState: "SUBMITTED" | "BLANK" | "MISSING";
  metrics: EssayGrammarMetrics;
  insight: EssayWritingInsight;
  issues: EssayGrammarIssue[];
}

export interface DeterministicEssayAnalysis {
  metrics: EssayGrammarMetrics;
  insight: EssayWritingInsight;
  issues: EssayGrammarIssue[];
}

// High-frequency academic & graduate-essay spelling dictionary (lowercase -> canonical)
const ACADEMIC_SPELLING_MAP: Readonly<Record<string, string>> = {
  acadamic: "academic",
  academmic: "academic",
  accomodate: "accommodate",
  accomodation: "accommodation",
  acheive: "achieve",
  acheived: "achieved",
  acheivement: "achievement",
  acheiving: "achieving",
  acknowlege: "acknowledge",
  acknowlegement: "acknowledgment",
  acros: "across",
  addres: "address",
  adress: "address",
  advancment: "advancement",
  aggreement: "agreement",
  analize: "analyze",
  analized: "analyzed",
  analizing: "analyzing",
  analisis: "analysis",
  anlysis: "analysis",
  aplicant: "applicant",
  aplication: "application",
  apropriate: "appropriate",
  arguement: "argument",
  assesment: "assessment",
  assigment: "assignment",
  basicly: "basically",
  becasue: "because",
  becuase: "because",
  begining: "beginning",
  beleive: "believe",
  belive: "believe",
  benificial: "beneficial",
  benifit: "benefit",
  benifits: "benefits",
  buisness: "business",
  bussiness: "business",
  calender: "calendar",
  capabilty: "capability",
  carear: "career",
  challange: "challenge",
  challanges: "challenges",
  challanging: "challenging",
  charachter: "character",
  colabration: "collaboration",
  colaboration: "collaboration",
  collegue: "colleague",
  collegues: "colleagues",
  comittee: "committee",
  commitee: "committee",
  committment: "commitment",
  comunication: "communication",
  communicaton: "communication",
  competancy: "competency",
  competancies: "competencies",
  concider: "consider",
  conclution: "conclusion",
  concious: "conscious",
  consistant: "consistent",
  continous: "continuous",
  contributon: "contribution",
  curiculum: "curriculum",
  curricullum: "curriculum",
  decison: "decision",
  decisons: "decisions",
  definately: "definitely",
  definitly: "definitely",
  dependant: "dependent",
  desireable: "desirable",
  developement: "development",
  developemnt: "development",
  devlopment: "development",
  diference: "difference",
  diferent: "different",
  diffrent: "different",
  dilema: "dilemma",
  disapoint: "disappoint",
  disipline: "discipline",
  documnet: "document",
  educaton: "education",
  educatonal: "educational",
  effectivness: "effectiveness",
  efficency: "efficiency",
  efficeint: "efficient",
  eligable: "eligible",
  embarass: "embarrass",
  emphisis: "emphasis",
  encorage: "encourage",
  enviroment: "environment",
  enviromental: "environmental",
  enviornment: "environment",
  equiptment: "equipment",
  especaly: "especially",
  espeically: "especially",
  evaluaton: "evaluation",
  evidance: "evidence",
  excellant: "excellent",
  excelent: "excellent",
  existance: "existence",
  experiance: "experience",
  experiances: "experiences",
  explaination: "explanation",
  facilty: "facility",
  familar: "familiar",
  finaly: "finally",
  foriegn: "foreign",
  futher: "further",
  futhermore: "furthermore",
  goverment: "government",
  governmnet: "government",
  gradute: "graduate",
  grammer: "grammar",
  gratefull: "grateful",
  guidence: "guidance",
  happend: "happened",
  helfull: "helpful",
  imediate: "immediate",
  imediately: "immediately",
  implementaton: "implementation",
  importnat: "important",
  importnance: "importance",
  improvment: "improvement",
  improvments: "improvements",
  independant: "independent",
  indvidual: "individual",
  infomation: "information",
  informaton: "information",
  inovative: "innovative",
  inovation: "innovation",
  instituton: "institution",
  instituion: "institution",
  inteligent: "intelligent",
  intersting: "interesting",
  intrest: "interest",
  knowlege: "knowledge",
  knowledgable: "knowledgeable",
  leadreship: "leadership",
  leardership: "leadership",
  learnig: "learning",
  litarature: "literature",
  maintenence: "maintenance",
  managment: "management",
  managemnt: "management",
  measurment: "measurement",
  methodolgy: "methodology",
  millenium: "millennium",
  neccessary: "necessary",
  necesary: "necessary",
  noticable: "noticeable",
  objecive: "objective",
  occured: "occurred",
  occurence: "occurrence",
  occuring: "occurring",
  oppertunity: "opportunity",
  oppurtunity: "opportunity",
  oppurtunities: "opportunities",
  organzation: "organization",
  organzational: "organizational",
  orginization: "organization",
  particpate: "participate",
  particpation: "participation",
  performace: "performance",
  perfomance: "performance",
  persue: "pursue",
  persuing: "pursuing",
  phenomenon: "phenomenon",
  posible: "possible",
  potenital: "potential",
  practicle: "practical",
  preperation: "preparation",
  prevelent: "prevalent",
  privilage: "privilege",
  probelm: "problem",
  probelms: "problems",
  procedue: "procedure",
  proffesional: "professional",
  profesional: "professional",
  proficiancy: "proficiency",
  progam: "program",
  progams: "programs",
  promot: "promote",
  psycHology: "psychology",
  psycology: "psychology",
  publicaton: "publication",
  qualifcation: "qualification",
  qualitatve: "qualitative",
  quantitatve: "quantitative",
  queston: "question",
  reasearch: "research",
  reserch: "research",
  reasearcher: "researcher",
  resercher: "researcher",
  recieve: "receive",
  recieved: "received",
  recieving: "receiving",
  recomend: "recommend",
  recomendation: "recommendation",
  referance: "reference",
  relevence: "relevance",
  relevent: "relevant",
  relieable: "reliable",
  requirment: "requirement",
  requirments: "requirements",
  resouce: "resource",
  resouces: "resources",
  responsibilty: "responsibility",
  responsiblity: "responsibility",
  scholary: "scholarly",
  scolarship: "scholarship",
  seperate: "separate",
  seperated: "separated",
  signficant: "significant",
  signifcant: "significant",
  similiar: "similar",
  sincerly: "sincerely",
  situaton: "situation",
  skils: "skills",
  soceity: "society",
  soluton: "solution",
  stratagy: "strategy",
  stratagies: "strategies",
  strenght: "strength",
  strenghten: "strengthen",
  studnet: "student",
  studnets: "students",
  succesful: "successful",
  succesfully: "successfully",
  sucess: "success",
  sucessful: "successful",
  sufficent: "sufficient",
  supervison: "supervision",
  sustanable: "sustainable",
  sustanability: "sustainability",
  sytem: "system",
  sytems: "systems",
  taht: "that",
  teachng: "teaching",
  technolgy: "technology",
  teh: "the",
  therefor: "therefore",
  thier: "their",
  thoroughly: "thoroughly",
  tommorow: "tomorrow",
  trough: "through",
  truely: "truly",
  understnd: "understand",
  understnding: "understanding",
  univeristy: "university",
  universty: "university",
  untill: "until",
  usefull: "useful",
  valuabel: "valuable",
  varous: "various",
  wether: "whether",
  wich: "which",
  writting: "writing",
  adn: "and",
};

const INFORMAL_SLANG_MAP: Readonly<Record<string, string>> = {
  gonna: "going to",
  wanna: "want to",
  gotta: "have to",
  kinda: "kind of",
  sorta: "sort of",
  dunno: "do not know",
  "ain't": "is not",
  btw: "by the way",
  imo: "in my opinion",
  imho: "in my opinion",
  tbh: "to be honest",
  lol: "(omit informal expression)",
  omg: "(omit informal expression)",
  idk: "I do not know",
  pls: "please",
  plz: "please",
  thru: "through",
  ur: "your",
  u: "you",
};

// Abbreviations whose trailing period does NOT end a sentence
const NON_TERMINAL_ABBREVIATIONS = new Set([
  "dr",
  "mr",
  "mrs",
  "ms",
  "prof",
  "sr",
  "jr",
  "st",
  "no",
  "fig",
  "sec",
  "vol",
  "pp",
  "vs",
  "etc",
  "al",
  "e.g",
  "i.e",
  "ph.d",
  "ed.d",
  "m.a",
  "m.s",
  "b.s",
  "b.a",
  "s.y",
  "u.s",
  "jan",
  "feb",
  "mar",
  "apr",
  "jun",
  "jul",
  "aug",
  "sep",
  "sept",
  "oct",
  "nov",
  "dec",
]);

// Words starting with a vowel letter that have a CONSONANT phonetic sound ("a university", not "an university")
const CONSONANT_SOUND_VOWEL_START = new Set([
  "university",
  "universities",
  "universal",
  "unique",
  "uniquely",
  "uniform",
  "uniforms",
  "unit",
  "units",
  "union",
  "unions",
  "united",
  "unity",
  "useful",
  "usefully",
  "usefulness",
  "useless",
  "user",
  "users",
  "usage",
  "usual",
  "usually",
  "utility",
  "utilities",
  "utilize",
  "utopian",
  "european",
  "europeans",
  "euro",
  "eulogy",
  "euphemism",
  "one",
  "once",
  "onetime",
  "one-way",
  "one-sided",
]);

// Words starting with silent 'h' that take "an" ("an hour", "an honest")
const VOWEL_SOUND_H_START = new Set([
  "hour",
  "hours",
  "hourly",
  "honest",
  "honestly",
  "honesty",
  "honor",
  "honors",
  "honorable",
  "honorary",
  "honour",
  "honourable",
  "heir",
  "heirs",
  "heiress",
  "herb",
  "herbs",
  "herbal",
]);

// Common acronyms that begin with vowel sounds when spoken ("an MBA", "an MPA", "an MAEd", "an MS", "an HR", "an IT", "an SPSS")
const VOWEL_SOUND_ACRONYMS = new Set([
  "mba",
  "mpa",
  "maed",
  "maie",
  "maip",
  "mat",
  "ms",
  "msm",
  "hr",
  "it",
  "lm",
  "llm",
  "ngo",
  "r&d",
  "spss",
  "sql",
  "html",
  "ai",
  "olsat",
  "earist",
  "egat",
]);

const CONSONANT_SOUND_ACRONYMS = new Set([
  "url",
  "usd",
  "usa",
  "uk",
  "ui",
  "ux",
  "un",
  "unesco",
  "unicef",
  "u.s",
]);

const DUPLICATE_WORD_ALLOWLIST = new Set(["had", "that", "can", "do"]);

const PROMPT_STOPWORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "but",
  "in",
  "on",
  "at",
  "to",
  "for",
  "of",
  "with",
  "by",
  "from",
  "as",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "will",
  "would",
  "shall",
  "should",
  "can",
  "could",
  "may",
  "might",
  "must",
  "this",
  "that",
  "these",
  "those",
  "it",
  "its",
  "you",
  "your",
  "yours",
  "we",
  "our",
  "they",
  "their",
  "i",
  "my",
  "me",
  "how",
  "what",
  "why",
  "when",
  "where",
  "who",
  "which",
  "about",
  "into",
  "through",
  "during",
  "before",
  "after",
  "above",
  "below",
  "between",
  "under",
  "again",
  "further",
  "then",
  "once",
  "here",
  "there",
  "all",
  "any",
  "both",
  "each",
  "few",
  "more",
  "most",
  "other",
  "some",
  "such",
  "no",
  "nor",
  "not",
  "only",
  "own",
  "same",
  "so",
  "than",
  "too",
  "very",
  "just",
  "write",
  "essay",
  "discuss",
  "explain",
  "describe",
  "response",
  "paragraph",
  "paragraphs",
  "words",
  "using",
  "provide",
  "give",
  "state",
  "please",
]);

const PLURAL_ONLY_SUBJECTS =
  "students|applicants|researchers|educators|teachers|learners|graduates|scholars|professionals|leaders|administrators|managers|employees|workers|colleagues|people|individuals|participants|respondents|institutions|universities|schools|organizations|programs|studies|findings|results|challenges|problems|issues|factors|skills|methods|approaches|strategies|policies|systems|data|tools|resources|opportunities|goals|objectives|experiences|practices|theories|concepts|ideas|changes|efforts|improvements|benefits|outcomes|communities";

const SINGULAR_ONLY_SUBJECTS =
  "student|applicant|researcher|educator|teacher|learner|graduate|scholar|professional|leader|administrator|manager|employee|person|individual|participant|respondent|institution|university|school|organization|program|study|research|education|learning|training|leadership|management|technology|knowledge|experience|methodology|curriculum|policy|system|approach|strategy|framework|thesis|dissertation|discipline|communication|collaboration|innovation|development|environment|society|community|government|industry|workplace|essay|writing|analysis|evaluation|assessment";

function preserveCase(source: string, replacement: string): string {
  if (!source) return replacement;
  if (source === source.toUpperCase() && source.length > 1) {
    return replacement.toUpperCase();
  }
  if (source[0] === source[0].toUpperCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function countSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, "");
  if (clean.length <= 3) return 1;
  const trimmed = clean
    .replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "")
    .replace(/^y/, "");
  const matches = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, matches ? matches.length : 1);
}

interface SentenceSpan {
  text: string;
  start: number;
  end: number;
  wordCount: number;
}

function isAbbreviationBeforeDot(text: string, dotIndex: number): boolean {
  // Check multi-dot abbreviations where dotIndex is an internal dot (e.g., "e.g.", "i.e.", "Ph.D.", "Ed.D.", "S.Y.", "U.S.", "M.A.", "M.S.", "B.S.")
  let start = dotIndex - 1;
  while (start >= 0 && /[A-Za-z.]/.test(text[start])) {
    start--;
  }
  let end = dotIndex + 1;
  while (end < text.length && /[A-Za-z.]/.test(text[end])) {
    end++;
  }
  const fullToken = text.slice(start + 1, end).toLowerCase().replace(/\.+$/, "");
  if (NON_TERMINAL_ABBREVIATIONS.has(fullToken)) return true;

  const tokenBefore = text.slice(start + 1, dotIndex).toLowerCase();
  if (!tokenBefore) return false;
  if (NON_TERMINAL_ABBREVIATIONS.has(tokenBefore)) return true;
  // Single capital letter initial (e.g., "J. Smith" or "M. A.")
  if (
    /^[a-z]$/.test(tokenBefore) &&
    text[dotIndex - 1] === text[dotIndex - 1].toUpperCase()
  ) {
    return true;
  }
  return false;
}

export function extractSentenceSpans(text: string): SentenceSpan[] {
  const spans: SentenceSpan[] = [];
  if (!text.trim()) return spans;

  let sentenceStart = 0;
  while (sentenceStart < text.length && /\s/.test(text[sentenceStart])) {
    sentenceStart++;
  }

  for (let i = sentenceStart; i < text.length; i++) {
    const ch = text[i];

    // Any line break ends the current sentence/paragraph so single-newline
    // paragraphs and headings never merge into the following line.
    if (ch === "\n" || ch === "\r") {
      const slice = text.slice(sentenceStart, i).trim();
      if (slice) {
        const words = slice.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? [];
        spans.push({
          text: slice,
          start: sentenceStart,
          end: i,
          wordCount: words.length,
        });
      }
      while (i < text.length && /\s/.test(text[i])) i++;
      sentenceStart = i;
      i--;
      continue;
    }

    if (ch === "." || ch === "!" || ch === "?") {
      // Skip numbered list markers at start of line/paragraph (e.g., "1. ", "2. ", "10. ")
      if (ch === "." && i > 0 && /\d/.test(text[i - 1])) {
        const lineStart = text.lastIndexOf("\n", i - 1) + 1;
        const prefixOnLine = text.slice(lineStart, i);
        if (/^\s*\d{1,2}$/.test(prefixOnLine)) {
          continue;
        }
      }
      // Skip decimal numbers (e.g., 3.14) and URLs/emails
      if (
        ch === "." &&
        i > 0 &&
        i + 1 < text.length &&
        /\d/.test(text[i - 1]) &&
        /\d/.test(text[i + 1])
      ) {
        continue;
      }
      if (ch === "." && isAbbreviationBeforeDot(text, i)) {
        continue;
      }
      // Consume consecutive terminal marks (e.g. "..." or "?!")
      let endIdx = i;
      while (
        endIdx + 1 < text.length &&
        (text[endIdx + 1] === "." ||
          text[endIdx + 1] === "!" ||
          text[endIdx + 1] === "?" ||
          text[endIdx + 1] === '"' ||
          text[endIdx + 1] === "'" ||
          text[endIdx + 1] === "”" ||
          text[endIdx + 1] === ")")
      ) {
        endIdx++;
      }
      const nextChar = text[endIdx + 1];
      if (
        nextChar === undefined ||
        /\s/.test(nextChar) ||
        /[A-Za-z]/.test(nextChar)
      ) {
        // Avoid splitting domain names like "ap.earist.edu.ph"
        if (
          ch === "." &&
          nextChar !== undefined &&
          /[a-z]/.test(nextChar) &&
          i > 0 &&
          /[a-z0-9]/.test(text[i - 1])
        ) {
          const surrounding = text.slice(
            Math.max(0, i - 15),
            Math.min(text.length, i + 15),
          );
          if (
            /https?:\/\/|www\.|@[A-Za-z0-9.-]+|\.(?:com|org|edu|gov|ph|net|io)\b/i.test(
              surrounding,
            )
          ) {
            continue;
          }
        }
        const slice = text.slice(sentenceStart, endIdx + 1).trim();
        if (slice) {
          const words = slice.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? [];
          spans.push({
            text: slice,
            start: sentenceStart,
            end: endIdx + 1,
            wordCount: words.length,
          });
        }
        let nextStart = endIdx + 1;
        while (nextStart < text.length && /\s/.test(text[nextStart])) {
          nextStart++;
        }
        sentenceStart = nextStart;
        i = nextStart - 1;
      }
    }
  }

  if (sentenceStart < text.length) {
    const slice = text.slice(sentenceStart).trim();
    if (slice) {
      const words = slice.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? [];
      spans.push({
        text: slice,
        start: sentenceStart,
        end: text.length,
        wordCount: words.length,
      });
    }
  }

  return spans;
}

export function computeReadabilityLabel(score: number): string {
  if (score <= 35) return "Graduate / Academic";
  if (score <= 55) return "College Level";
  if (score <= 75) return "Standard Academic";
  return "Accessible / General";
}

export function computeMechanicsScore(
  wordCount: number,
  issues: EssayGrammarIssue[],
): number {
  if (wordCount === 0) return 0;
  if (issues.length === 0) return 100;

  let weightedPenalty = 0;
  for (const issue of issues) {
    if (issue.category === "GRAMMAR") {
      weightedPenalty += 4.5;
    } else if (issue.category === "SPELLING") {
      weightedPenalty += 4.0;
    } else if (issue.category === "PUNCTUATION") {
      weightedPenalty += 2.5;
    } else {
      weightedPenalty += 1.5;
    }
  }

  // Normalize against length so longer essays are not penalized unfairly relative to short ones
  const lengthScale = Math.max(1, wordCount / 80);
  const normalizedPenalty = weightedPenalty / lengthScale;
  const score = Math.max(0, Math.min(100, Math.round(100 - normalizedPenalty)));
  // Never display 100% when one or more issues were detected
  return Math.min(99, score);
}

export function computeEssayMetrics(
  responseText: string,
  issues: EssayGrammarIssue[],
): EssayGrammarMetrics {
  const trimmed = responseText.trim();
  const words = trimmed
    ? (trimmed.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) ?? [])
    : [];
  const wordCount = words.length;
  const paragraphs = trimmed
    ? trimmed.split(/\r?\n+/).filter((p) => p.trim().length > 0)
    : [];
  const paragraphCount = paragraphs.length;
  const sentences = extractSentenceSpans(responseText);
  const sentenceCount =
    sentences.length > 0 ? sentences.length : wordCount > 0 ? 1 : 0;

  const avgWordsPerSentence =
    sentenceCount > 0
      ? Math.round((wordCount / sentenceCount) * 10) / 10
      : 0;

  const uniqueSet = new Set(words.map((w) => w.toLowerCase()));
  const uniqueWordCount = uniqueSet.size;
  const lexicalDiversity =
    wordCount > 0 ? Math.round((uniqueWordCount / wordCount) * 1000) / 10 : 0;

  const totalSyllables = words.reduce((acc, w) => acc + countSyllables(w), 0);
  const rawFlesch =
    wordCount > 0 && sentenceCount > 0
      ? 206.835 -
        1.015 * (wordCount / sentenceCount) -
        84.6 * (totalSyllables / wordCount)
      : 0;
  const readabilityScore =
    wordCount > 0
      ? Math.max(0, Math.min(100, Math.round(rawFlesch * 10) / 10))
      : 0;

  const categoryCounts: Record<EssayGrammarCategory, number> = {
    GRAMMAR: 0,
    SPELLING: 0,
    PUNCTUATION: 0,
    STYLE: 0,
  };
  for (const issue of issues) {
    categoryCounts[issue.category]++;
  }

  return {
    wordCount,
    sentenceCount,
    paragraphCount,
    characterCount: responseText.length,
    avgWordsPerSentence,
    uniqueWordCount,
    lexicalDiversity,
    readabilityScore,
    readabilityLabel:
      wordCount > 0 ? computeReadabilityLabel(readabilityScore) : "Not Available",
    mechanicsScore: computeMechanicsScore(wordCount, issues),
    issueCount: issues.length,
    categoryCounts,
  };
}

function shouldUseAn(nextWord: string): boolean | null {
  const lower = nextWord.toLowerCase();
  if (!/^[a-z]/.test(lower)) return null;

  // All-caps acronyms (e.g. "MBA", "URL", "SQL")
  if (nextWord === nextWord.toUpperCase() && nextWord.length >= 2) {
    if (VOWEL_SOUND_ACRONYMS.has(lower)) return true;
    if (CONSONANT_SOUND_ACRONYMS.has(lower)) return false;
    // Letters F, H, L, M, N, R, S, X start with a vowel sound when spelled out
    if (/^[aefhilmnorsx]/.test(lower) && nextWord.length <= 4) return true;
    return false;
  }

  if (CONSONANT_SOUND_VOWEL_START.has(lower)) return false;
  if (VOWEL_SOUND_H_START.has(lower)) return true;
  if (/^(?:uni[a-z]+|eu[a-z]+|use[a-z]*)/.test(lower)) {
    // Only apply consonant-sound shortcut to known /ju:/ prefixes, not "unimportant", "understand", "unusual"
    if (
      /^(?:unif|unil|unim|unio|uniq|unis|unit|univ|use|usur|utop|eul|eup|eur)/.test(
        lower,
      )
    ) {
      return false;
    }
  }
  return /^[aeiou]/.test(lower);
}

interface RawCandidateIssue {
  category: EssayGrammarCategory;
  severity: EssayGrammarSeverity;
  ruleId: string;
  originalText: string;
  suggestion: string;
  explanation: string;
  offset: number;
  length: number;
  source: "rule" | "llm";
}

function collectRegexIssues(
  text: string,
  regex: RegExp,
  builder: (match: RegExpExecArray) => RawCandidateIssue | null,
  out: RawCandidateIssue[],
): void {
  regex.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const issue = builder(match);
    if (issue && issue.length > 0) {
      out.push(issue);
    }
    if (match.index === regex.lastIndex) {
      regex.lastIndex++;
    }
  }
}

export function detectDeterministicIssues(text: string): EssayGrammarIssue[] {
  if (!text || !text.trim()) return [];

  const candidates: RawCandidateIssue[] = [];

  // -------------------------------------------------------------------------
  // 1. SPELLING — Academic misspelling lexicon & consecutive repeated words
  // -------------------------------------------------------------------------
  collectRegexIssues(
    text,
    /\b([A-Za-z]+)\b/g,
    (m) => {
      const word = m[1];
      const lower = word.toLowerCase();
      const correction = ACADEMIC_SPELLING_MAP[lower];
      if (!correction || correction === lower) return null;
      return {
        category: "SPELLING",
        severity: "ERROR",
        ruleId: "SPELLING_LEXICON",
        originalText: word,
        suggestion: preserveCase(word, correction),
        explanation: `Possible spelling error: "${word}" is typically spelled "${preserveCase(word, correction)}".`,
        offset: m.index,
        length: word.length,
        source: "rule",
      };
    },
    candidates,
  );

  // Consecutive duplicate words (e.g., "the the", "is is", "to to")
  collectRegexIssues(
    text,
    /\b([A-Za-z]{2,})\s+\1\b/gi,
    (m) => {
      const firstWord = m[1];
      if (DUPLICATE_WORD_ALLOWLIST.has(firstWord.toLowerCase())) return null;
      return {
        category: "SPELLING",
        severity: "ERROR",
        ruleId: "DUPLICATE_WORD",
        originalText: m[0],
        suggestion: firstWord,
        explanation: `Repeated consecutive word "${firstWord}". Remove the duplicate occurrence.`,
        offset: m.index,
        length: m[0].length,
        source: "rule",
      };
    },
    candidates,
  );

  // -------------------------------------------------------------------------
  // 2. GRAMMAR — Subject-Verb Agreement, Verb Forms, Articles, Determiners, Confused Words
  // -------------------------------------------------------------------------

  // 2a. Plural pronoun + singular verb ("they is/was/has", "we is/was/has", "you is/was/has")
  collectRegexIssues(
    text,
    /\b(they|we|you)\s+(is|was|has|does)\b/gi,
    (m) => {
      const subj = m[1];
      const verb = m[2].toLowerCase();
      const fixMap: Record<string, string> = {
        is: "are",
        was: "were",
        has: "have",
        does: "do",
      };
      const fixedVerb = preserveCase(m[2], fixMap[verb]);
      return {
        category: "GRAMMAR",
        severity: "ERROR",
        ruleId: "SUBJECT_VERB_AGREEMENT",
        originalText: m[0],
        suggestion: `${subj} ${fixedVerb}`,
        explanation: `Subject-verb agreement: plural subject "${subj}" requires "${fixedVerb}" instead of "${m[2]}".`,
        offset: m.index,
        length: m[0].length,
        source: "rule",
      };
    },
    candidates,
  );

  // 2b. Singular 3rd-person pronoun + plural verb ("he/she/it are/were/have/do")
  collectRegexIssues(
    text,
    /\b(he|she|it)\s+(are|were|have|do)\b(?!\s+not\s+only)/gi,
    (m) => {
      const subj = m[1];
      const verb = m[2].toLowerCase();
      // Guard subjunctive "if it were" / "as if he were" / "wish it were"
      const before = text.slice(Math.max(0, m.index - 12), m.index).toLowerCase();
      if (verb === "were" && /\b(?:if|wish|though|whether)\s+$/.test(before)) {
        return null;
      }
      const fixMap: Record<string, string> = {
        are: "is",
        were: "was",
        have: "has",
        do: "does",
      };
      const fixedVerb = preserveCase(m[2], fixMap[verb]);
      return {
        category: "GRAMMAR",
        severity: "ERROR",
        ruleId: "SUBJECT_VERB_AGREEMENT",
        originalText: m[0],
        suggestion: `${subj} ${fixedVerb}`,
        explanation: `Subject-verb agreement: singular subject "${subj}" requires "${fixedVerb}" instead of "${m[2]}".`,
        offset: m.index,
        length: m[0].length,
        source: "rule",
      };
    },
    candidates,
  );

  // 2c. Plural academic noun + singular verb ("students is/was/has/does")
  collectRegexIssues(
    text,
    new RegExp(`\\b(${PLURAL_ONLY_SUBJECTS})\\s+(is|was|has|does)\\b`, "gi"),
    (m) => {
      const noun = m[1];
      const verb = m[2].toLowerCase();
      // Guard phrases like "a group of students is" / "each of the students has" / "one of the challenges is"
      const before = text.slice(Math.max(0, m.index - 35), m.index).toLowerCase();
      if (
        /\b(?:one|each|none|number|group|set|list|collection|lack|level|quality|impact|role|purpose|goal|type|kind|part|series|variety|range|percentage|majority|rate|use|integration|development|improvement|application|evaluation|analysis|study|effect|importance|understanding|knowledge|process|practice|discipline|goal|aim)\s+of\s+(?:the\s+|these\s+|those\s+|my\s+|our\s+|their\s+|such\s+|graduate\s+|academic\s+|research\s+|current\s+|various\s+|many\s+)?$/.test(
          before,
        )
      ) {
        return null;
      }
      // "data is" is increasingly accepted in informal usage, though "data are" is formal; avoid flagging "data is" to prevent false positives
      if (noun.toLowerCase() === "data" && (verb === "is" || verb === "was")) {
        return null;
      }
      const fixMap: Record<string, string> = {
        is: "are",
        was: "were",
        has: "have",
        does: "do",
      };
      const fixedVerb = preserveCase(m[2], fixMap[verb]);
      return {
        category: "GRAMMAR",
        severity: "ERROR",
        ruleId: "SUBJECT_VERB_AGREEMENT",
        originalText: m[0],
        suggestion: `${noun} ${fixedVerb}`,
        explanation: `Subject-verb agreement: plural subject "${noun}" requires the plural verb "${fixedVerb}".`,
        offset: m.index,
        length: m[0].length,
        source: "rule",
      };
    },
    candidates,
  );

  // 2d. Singular academic noun + plural verb ("this study are/were/have", "the student are/were/have")
  collectRegexIssues(
    text,
    new RegExp(
      `\\b(the|a|an|this|that|my|our|their|each|every)\\s+(${SINGULAR_ONLY_SUBJECTS})\\s+(are|were|have)\\b`,
      "gi",
    ),
    (m) => {
      const det = m[1];
      const noun = m[2];
      const verb = m[3].toLowerCase();
      // Guard compound subjects like "education and training are" or "research and development have"
      const before = text.slice(Math.max(0, m.index - 20), m.index).toLowerCase();
      if (/\band\s+$/.test(before)) return null;
      const fixMap: Record<string, string> = {
        are: "is",
        were: "was",
        have: "has",
      };
      const fixedVerb = preserveCase(m[3], fixMap[verb]);
      return {
        category: "GRAMMAR",
        severity: "ERROR",
        ruleId: "SUBJECT_VERB_AGREEMENT",
        originalText: m[0],
        suggestion: `${det} ${noun} ${fixedVerb}`,
        explanation: `Subject-verb agreement: singular subject "${det} ${noun}" requires "${fixedVerb}" instead of "${m[3]}".`,
        offset: m.index,
        length: m[0].length,
        source: "rule",
      };
    },
    candidates,
  );

  // 2e. Existential "there is/was" + plural quantifier/noun ("there is many/several/various ...")
  collectRegexIssues(
    text,
    /\b(there)\s+(is|was)\s+(many|several|various|numerous|multiple|few|two|three|four|five)\b/gi,
    (m) => {
      const fixedVerb = m[2].toLowerCase() === "is" ? "are" : "were";
      return {
        category: "GRAMMAR",
        severity: "ERROR",
        ruleId: "EXISTENTIAL_AGREEMENT",
        originalText: m[0],
        suggestion: `${m[1]} ${preserveCase(m[2], fixedVerb)} ${m[3]}`,
        explanation: `Plural quantifier "${m[3]}" requires "${fixedVerb}" instead of "${m[2]}".`,
        offset: m.index,
        length: m[0].length,
        source: "rule",
      };
    },
    candidates,
  );

  // 2f. Modal verb + inflected/past verb ("will improves", "can achieves", "should went", "must has")
  collectRegexIssues(
    text,
    /\b(can|could|will|would|should|must|may|might)\s+(?:also\s+|not\s+)?(is|are|was|were|has|went|did|saw|wrote|took|gave|became|began|improves|achieves|develops|creates|provides|requires|helps|allows|enables|supports|promotes|strengthens|contributes|demonstrates|encourages|enhances|addresses|produces|increases|reduces|builds|leads|plays|shows|makes|needs|wants|uses|learns|works|studies|gains|applies|solves|understands)\b/gi,
    (m) => {
      const modal = m[1];
      const badVerb = m[2].toLowerCase();
      const middle = m[0].slice(m[1].length, m[0].length - m[2].length);
      const baseMap: Record<string, string> = {
        is: "be",
        are: "be",
        was: "be",
        were: "be",
        has: "have",
        went: "go",
        did: "do",
        saw: "see",
        wrote: "write",
        took: "take",
        gave: "give",
        became: "become",
        began: "begin",
        studies: "study",
        applies: "apply",
        addresses: "address",
      };
      const baseVerb =
        baseMap[badVerb] ??
        (badVerb.endsWith("ies")
          ? badVerb.slice(0, -3) + "y"
          : badVerb.endsWith("s")
            ? badVerb.slice(0, -1)
            : badVerb);
      const fixed = `${modal}${middle}${preserveCase(m[2], baseVerb)}`;
      return {
        category: "GRAMMAR",
        severity: "ERROR",
        ruleId: "MODAL_VERB_FORM",
        originalText: m[0],
        suggestion: fixed,
        explanation: `Modal verb "${modal}" must be followed by the base verb form "${baseVerb}".`,
        offset: m.index,
        length: m[0].length,
        source: "rule",
      };
    },
    candidates,
  );

  // 2g. Auxiliary "did/does/do + not" + past tense or 3rd-person verb ("did not went", "does not has")
  collectRegexIssues(
    text,
    /\b(did|does|do|didn't|doesn't|don't)\s+(?:not\s+)?(went|had|has|was|were|did|saw|wrote|took|gave|made|found|knew|came|became|began|improved|achieved|developed|created|provided|learned|studied|completed|understood|believed|needed|wanted|worked)\b/gi,
    (m) => {
      const aux = m[1];
      const badVerb = m[2].toLowerCase();
      const middle = m[0].slice(m[1].length, m[0].length - m[2].length);
      const baseMap: Record<string, string> = {
        went: "go",
        had: "have",
        has: "have",
        was: "be",
        were: "be",
        did: "do",
        saw: "see",
        wrote: "write",
        took: "take",
        gave: "give",
        made: "make",
        found: "find",
        knew: "know",
        came: "come",
        became: "become",
        began: "begin",
        improved: "improve",
        achieved: "achieve",
        developed: "develop",
        created: "create",
        provided: "provide",
        learned: "learn",
        studied: "study",
        completed: "complete",
        understood: "understand",
        believed: "believe",
        needed: "need",
        wanted: "want",
        worked: "work",
      };
      const baseVerb = baseMap[badVerb];
      if (!baseVerb) return null;
      return {
        category: "GRAMMAR",
        severity: "ERROR",
        ruleId: "AUXILIARY_VERB_FORM",
        originalText: m[0],
        suggestion: `${aux}${middle}${preserveCase(m[2], baseVerb)}`,
        explanation: `After auxiliary "${aux}", use the base form "${baseVerb}" rather than "${m[2]}".`,
        offset: m.index,
        length: m[0].length,
        source: "rule",
      };
    },
    candidates,
  );

  // 2h. Perfect auxiliary ("has/have/had") + simple past irregular verb ("has went", "have wrote")
  collectRegexIssues(
    text,
    /\b(has|have|had)\s+(went|wrote|spoke|took|gave|broke|chose|drove|grew|knew|saw|began|ran|drank|sang|swam)\b/gi,
    (m) => {
      const aux = m[1];
      const bad = m[2].toLowerCase();
      const participleMap: Record<string, string> = {
        went: "gone",
        wrote: "written",
        spoke: "spoken",
        took: "taken",
        gave: "given",
        broke: "broken",
        chose: "chosen",
        drove: "driven",
        grew: "grown",
        knew: "known",
        saw: "seen",
        began: "begun",
        ran: "run",
        drank: "drunk",
        sang: "sung",
        swam: "swum",
      };
      const fixed = participleMap[bad];
      if (!fixed) return null;
      return {
        category: "GRAMMAR",
        severity: "ERROR",
        ruleId: "PERFECT_PARTICIPLE",
        originalText: m[0],
        suggestion: `${aux} ${preserveCase(m[2], fixed)}`,
        explanation: `Use the past participle "${fixed}" after "${aux}" instead of "${m[2]}".`,
        offset: m.index,
        length: m[0].length,
        source: "rule",
      };
    },
    candidates,
  );

  // 2i. Infinitive "to" + past tense verb ("to improved", "to achieved", "to went")
  collectRegexIssues(
    text,
    /\b(to)\s+(went|improved|achieved|developed|created|provided|learned|studied|completed|understood|analyzed|evaluated|strengthened|enhanced|addressed|contributed|demonstrated|promoted|supported|established|implemented|acquired|pursued|advanced|expanded|resolved)\b/gi,
    (m) => {
      // Guard prepositional "to" + participial adjective ("lead to improved outcomes", "contribute to enhanced learning")
      const after = text.slice(m.index + m[0].length, m.index + m[0].length + 25).toLowerCase();
      const before = text.slice(Math.max(0, m.index - 20), m.index).toLowerCase();
      if (
        /\b(?:lead|leads|led|leading|contribute|contributes|contributed|result|results|access|exposure|compared|due|prior|related)\s+$/.test(
          before,
        ) &&
        /^\s+[a-z]+/.test(after)
      ) {
        return null;
      }
      const bad = m[2].toLowerCase();
      const baseMap: Record<string, string> = {
        went: "go",
        improved: "improve",
        achieved: "achieve",
        developed: "develop",
        created: "create",
        provided: "provide",
        learned: "learn",
        studied: "study",
        completed: "complete",
        understood: "understand",
        analyzed: "analyze",
        evaluated: "evaluate",
        strengthened: "strengthen",
        enhanced: "enhance",
        addressed: "address",
        contributed: "contribute",
        demonstrated: "demonstrate",
        promoted: "promote",
        supported: "support",
        established: "establish",
        implemented: "implement",
        acquired: "acquire",
        pursued: "pursue",
        advanced: "advance",
        expanded: "expand",
        resolved: "resolve",
      };
      const base = baseMap[bad];
      if (!base) return null;
      return {
        category: "GRAMMAR",
        severity: "ERROR",
        ruleId: "INFINITIVE_VERB_FORM",
        originalText: m[0],
        suggestion: `${m[1]} ${preserveCase(m[2], base)}`,
        explanation: `Infinitive "to" should be followed by the base verb "${base}" instead of "${m[2]}".`,
        offset: m.index,
        length: m[0].length,
        source: "rule",
      };
    },
    candidates,
  );

  // 2j. Article usage ("a" vs "an")
  collectRegexIssues(
    text,
    /\b(a|an)\s+([A-Za-z][A-Za-z'-]*)\b/gi,
    (m) => {
      const article = m[1];
      const nextWord = m[2];
      // Skip single-letter references like "a and b" or "grade A in"
      if (
        article.toLowerCase() === "a" &&
        /^(?:and|or|to|is|was|in|on|at|for|with|by|of|as)$/i.test(nextWord)
      ) {
        return null;
      }
      const needsAn = shouldUseAn(nextWord);
      if (needsAn === null) return null;
      const isAn = article.toLowerCase() === "an";
      if (isAn === needsAn) return null;
      const expected = preserveCase(article, needsAn ? "an" : "a");
      return {
        category: "GRAMMAR",
        severity: "ERROR",
        ruleId: "ARTICLE_USAGE",
        originalText: m[0],
        suggestion: `${expected} ${nextWord}`,
        explanation: `Use "${expected}" before "${nextWord}" based on its initial ${needsAn ? "vowel" : "consonant"} sound.`,
        offset: m.index,
        length: m[0].length,
        source: "rule",
      };
    },
    candidates,
  );

  // 2k. Determiner-number agreement ("this/that + plural", "these/those + singular", "much/less + plural")
  collectRegexIssues(
    text,
    new RegExp(`\\b(this|that)\\s+(${PLURAL_ONLY_SUBJECTS})\\b`, "gi"),
    (m) => {
      // Guard relative clause "that students..." ("the skills that students develop")
      const before = text.slice(Math.max(0, m.index - 25), m.index).toLowerCase();
      if (
        m[1].toLowerCase() === "that" &&
        /\b(?:skills|ways|way|idea|fact|belief|view|claim|evidence|knowledge|tools|methods|problems|challenges|issues|goals|programs|courses|ensure|ensures|show|shows|believe|believes|means|mean|suggest|suggests|indicate|indicates|demonstrate|demonstrates|recognize|recognizes|understand|understands|realize|realizes|note|notes|argue|argues|state|states|think|thinks|know|knows|see|sees|find|finds|hope|hopes|expect|expects|require|requires|allow|allows|so|such)\s+$/.test(
          before,
        )
      ) {
        return null;
      }
      const fixedDet =
        m[1].toLowerCase() === "this"
          ? preserveCase(m[1], "these")
          : preserveCase(m[1], "those");
      return {
        category: "GRAMMAR",
        severity: "ERROR",
        ruleId: "DETERMINER_AGREEMENT",
        originalText: m[0],
        suggestion: `${fixedDet} ${m[2]}`,
        explanation: `Plural noun "${m[2]}" should be paired with "${fixedDet}" instead of "${m[1]}".`,
        offset: m.index,
        length: m[0].length,
        source: "rule",
      };
    },
    candidates,
  );

  collectRegexIssues(
    text,
    new RegExp(
      `\\b(these|those)\\s+(${SINGULAR_ONLY_SUBJECTS})\\b(?!\\s+(?:and|or|students|programs|studies|methods|skills|challenges|issues|courses|goals|practices|policies|systems|tools|resources|leaders|educators|researchers|institutions|outcomes))`,
      "gi",
    ),
    (m) => {
      const fixedDet =
        m[1].toLowerCase() === "these"
          ? preserveCase(m[1], "this")
          : preserveCase(m[1], "that");
      return {
        category: "GRAMMAR",
        severity: "ERROR",
        ruleId: "DETERMINER_AGREEMENT",
        originalText: m[0],
        suggestion: `${fixedDet} ${m[2]}`,
        explanation: `Singular noun "${m[2]}" should be paired with "${fixedDet}" instead of "${m[1]}".`,
        offset: m.index,
        length: m[0].length,
        source: "rule",
      };
    },
    candidates,
  );

  collectRegexIssues(
    text,
    new RegExp(`\\b(much|less)\\s+(${PLURAL_ONLY_SUBJECTS})\\b`, "gi"),
    (m) => {
      const det = m[1].toLowerCase();
      if (m[2].toLowerCase() === "data") return null;
      const fixed = preserveCase(m[1], det === "much" ? "many" : "fewer");
      return {
        category: "GRAMMAR",
        severity: "WARNING",
        ruleId: "QUANTIFIER_AGREEMENT",
        originalText: m[0],
        suggestion: `${fixed} ${m[2]}`,
        explanation: `Use "${fixed}" with countable plural noun "${m[2]}" instead of "${m[1]}".`,
        offset: m.index,
        length: m[0].length,
        source: "rule",
      };
    },
    candidates,
  );

  // 2l. Double comparatives / superlatives ("more better", "most highest")
  collectRegexIssues(
    text,
    /\b(more)\s+(better|worse|easier|faster|stronger|higher|lower|greater|clearer|deeper|broader|larger|smaller|simpler|harder)\b/gi,
    (m) => ({
      category: "GRAMMAR",
      severity: "ERROR",
      ruleId: "DOUBLE_COMPARATIVE",
      originalText: m[0],
      suggestion: preserveCase(m[1], m[2].toLowerCase()),
      explanation: `Avoid double comparative "${m[0]}"; "${m[2]}" is already comparative.`,
      offset: m.index,
      length: m[0].length,
      source: "rule",
    }),
    candidates,
  );

  collectRegexIssues(
    text,
    /\b(most)\s+(best|worst|highest|lowest|greatest|strongest|easiest|fastest|largest|smallest|clearest|deepest)\b/gi,
    (m) => ({
      category: "GRAMMAR",
      severity: "ERROR",
      ruleId: "DOUBLE_SUPERLATIVE",
      originalText: m[0],
      suggestion: preserveCase(m[1], m[2].toLowerCase()),
      explanation: `Avoid double superlative "${m[0]}"; "${m[2]}" is already superlative.`,
      offset: m.index,
      length: m[0].length,
      source: "rule",
    }),
    candidates,
  );

  // 2m. Contextual confused words
  // "their is/are/was/were" -> "there is/are/was/were"
  collectRegexIssues(
    text,
    /\b(their)\s+(is|are|was|were)\b/gi,
    (m) => ({
      category: "GRAMMAR",
      severity: "ERROR",
      ruleId: "CONFUSED_WORD_THERE_THEIR",
      originalText: m[0],
      suggestion: `${preserveCase(m[1], "there")} ${m[2]}`,
      explanation: `Use existential "${preserveCase(m[1], "there")}" instead of possessive "${m[1]}".`,
      offset: m.index,
      length: m[0].length,
      source: "rule",
    }),
    candidates,
  );

  // "in/with/through/for there + noun" -> "their"
  collectRegexIssues(
    text,
    new RegExp(
      `\\b(in|with|through|for|of|from|about|improve|develop|strengthen|achieve|pursue|support)\\s+(there)\\s+(${SINGULAR_ONLY_SUBJECTS}|${PLURAL_ONLY_SUBJECTS}|own|work|career|careers|field|fields|lives|role|roles)\\b`,
      "gi",
    ),
    (m) => ({
      category: "GRAMMAR",
      severity: "ERROR",
      ruleId: "CONFUSED_WORD_THERE_THEIR",
      originalText: `${m[2]} ${m[3]}`,
      suggestion: `${preserveCase(m[2], "their")} ${m[3]}`,
      explanation: `Use possessive "${preserveCase(m[2], "their")}" before "${m[3]}" instead of "${m[2]}".`,
      offset: m.index + m[1].length + 1,
      length: m[2].length + 1 + m[3].length,
      source: "rule",
    }),
    candidates,
  );

  // "comparative + then" -> "than"
  collectRegexIssues(
    text,
    /\b(more|better|greater|higher|lower|stronger|faster|easier|deeper|broader|larger|smaller|less|fewer|rather|other)\s+(then)\b/gi,
    (m) => {
      const thenOffset = m.index + m[0].length - m[2].length;
      const fixedThan = preserveCase(m[2], "than");
      return {
        category: "GRAMMAR",
        severity: "ERROR",
        ruleId: "CONFUSED_WORD_THAN_THEN",
        originalText: m[2],
        suggestion: fixedThan,
        explanation: `Use "${fixedThan}" for comparisons after "${m[1]}" instead of "${m[2]}".`,
        offset: thenOffset,
        length: m[2].length,
        source: "rule",
      };
    },
    candidates,
  );

  // "should/could/would/must of" -> "have"
  collectRegexIssues(
    text,
    /\b(should|could|would|must|might|may)\s+(of)\b/gi,
    (m) => ({
      category: "GRAMMAR",
      severity: "ERROR",
      ruleId: "MODAL_OF_HAVE",
      originalText: m[0],
      suggestion: `${m[1]} ${preserveCase(m[2], "have")}`,
      explanation: `Use "${m[1]} have" rather than "${m[0]}".`,
      offset: m.index,
      length: m[0].length,
      source: "rule",
    }),
    candidates,
  );

  // "it's" used as possessive before common abstract nouns ("it's impact/role/purpose...")
  collectRegexIssues(
    text,
    /\b(it['’]s)\s+(impact|role|purpose|effect|effects|goal|goals|value|quality|success|importance|ability|potential|mission|vision|objective|objectives|structure|design|outcome|outcomes|relevance|contribution|influence|benefits|effectiveness|own)\b/gi,
    (m) => ({
      category: "GRAMMAR",
      severity: "ERROR",
      ruleId: "CONFUSED_WORD_ITS",
      originalText: m[0],
      suggestion: `${preserveCase(m[1], "its")} ${m[2]}`,
      explanation: `Use the possessive "${preserveCase(m[1], "its")}" (without an apostrophe) before "${m[2]}".`,
      offset: m.index,
      length: m[0].length,
      source: "rule",
    }),
    candidates,
  );

  // "the/a/positive/negative/significant/direct/major affect" -> "effect"
  collectRegexIssues(
    text,
    /\b(the|a|an|positive|negative|significant|direct|major|lasting|profound|strong|long-term)\s+(affect)\s+(of|on|in|that|to)\b/gi,
    (m) => ({
      category: "GRAMMAR",
      severity: "ERROR",
      ruleId: "CONFUSED_WORD_AFFECT_EFFECT",
      originalText: `${m[1]} ${m[2]}`,
      suggestion: `${m[1]} ${preserveCase(m[2], "effect")}`,
      explanation: `Use the noun "${preserveCase(m[2], "effect")}" rather than the verb "${m[2]}".`,
      offset: m.index,
      length: m[1].length + 1 + m[2].length,
      source: "rule",
    }),
    candidates,
  );

  // "will/can/may/might/should/could/to effect + noun" (excluding "effect change/reforms")
  collectRegexIssues(
    text,
    /\b(will|can|may|might|should|could|would|to)\s+(effect)\s+(the|our|my|their|student|students|learning|education|research|performance|quality|growth|outcomes|society|organizations|communities)\b/gi,
    (m) => ({
      category: "GRAMMAR",
      severity: "ERROR",
      ruleId: "CONFUSED_WORD_AFFECT_EFFECT",
      originalText: `${m[1]} ${m[2]}`,
      suggestion: `${m[1]} ${preserveCase(m[2], "affect")}`,
      explanation: `Use the verb "${preserveCase(m[2], "affect")}" (meaning to influence) rather than "${m[2]}".`,
      offset: m.index,
      length: m[1].length + 1 + m[2].length,
      source: "rule",
    }),
    candidates,
  );

  // Multi-word fused typos ("alot", "eachother", "infront", "atleast", "everytime", "infact")
  const FUSED_WORD_MAP: Record<string, string> = {
    alot: "a lot",
    eachother: "each other",
    infront: "in front",
    atleast: "at least",
    everytime: "every time",
    infact: "in fact",
    incase: "in case",
  };
  collectRegexIssues(
    text,
    /\b(alot|eachother|infront|atleast|everytime|infact|incase)\b/gi,
    (m) => {
      const replacement = preserveCase(m[1], FUSED_WORD_MAP[m[1].toLowerCase()]);
      return {
        category: "SPELLING",
        severity: "ERROR",
        ruleId: "FUSED_WORDS",
        originalText: m[1],
        suggestion: replacement,
        explanation: `"${m[1]}" should be written as two separate words: "${replacement}".`,
        offset: m.index,
        length: m[1].length,
        source: "rule",
      };
    },
    candidates,
  );

  // -------------------------------------------------------------------------
  // 3. PUNCTUATION & MECHANICS
  // -------------------------------------------------------------------------

  // 3a. Standalone lowercase pronoun "i" (" i ", ".i ", " i'm", " i've", " i'll", " i'd")
  collectRegexIssues(
    text,
    /(^|[\s("“.!?])(i)(?=$|[\s.,;:!?)"”]|['’](?:m|ve|ll|d)\b)/gm,
    (m) => {
      const prefix = m[1];
      const pos = m.index + prefix.length;
      // Avoid flagging Roman numeral list markers like "(i)"
      if (prefix === "(" && text[pos + 1] === ")") return null;
      return {
        category: "PUNCTUATION",
        severity: "ERROR",
        ruleId: "LOWERCASE_PRONOUN_I",
        originalText: "i",
        suggestion: "I",
        explanation: `The first-person pronoun "I" must always be capitalized.`,
        offset: pos,
        length: 1,
        source: "rule",
      };
    },
    candidates,
  );

  // 3b. Lowercase sentence start (beginning of essay/paragraph or after sentence-ending punctuation)
  const sentences = extractSentenceSpans(text);
  for (const s of sentences) {
    // Advance past leading numbered list prefix such as "1. " or "2) "
    let checkStart = s.start;
    const listPrefix = text.slice(s.start, s.end).match(/^\d{1,2}[.)]\s+/);
    if (listPrefix) {
      checkStart += listPrefix[0].length;
    }
    const firstChar = text[checkStart];
    if (firstChar && /^[a-z]$/.test(firstChar)) {
      const wordMatch = text.slice(checkStart).match(/^[a-z]+/);
      const word = wordMatch ? wordMatch[0] : firstChar;
      // Skip if already caught as standalone lowercase "i"
      if (word === "i") continue;
      // Skip URLs or domain-like starts
      if (/^(?:https?|www)\b/.test(word)) continue;
      candidates.push({
        category: "PUNCTUATION",
        severity: "ERROR",
        ruleId: "SENTENCE_CAPITALIZATION",
        originalText: word,
        suggestion: word[0].toUpperCase() + word.slice(1),
        explanation: `Capitalize the first word of the sentence: "${word[0].toUpperCase() + word.slice(1)}".`,
        offset: checkStart,
        length: word.length,
        source: "rule",
      });
    }
  }

  // 3c. Missing terminal punctuation at the end of a paragraph (4+ words)
  let searchPos = 0;
  const rawParagraphs = text.split(/\n\s*\n+/);
  for (const rawP of rawParagraphs) {
    const idx = text.indexOf(rawP, searchPos);
    if (idx === -1) continue;
    searchPos = idx + rawP.length;
    const trimmedRight = rawP.replace(/\s+$/, "");
    if (!trimmedRight) continue;
    const wordMatches = trimmedRight.match(/[A-Za-z]+/g) ?? [];
    const lastChar = trimmedRight[trimmedRight.length - 1];
    if (wordMatches.length >= 4 && /[A-Za-z0-9]/.test(lastChar)) {
      const lastWordMatch = trimmedRight.match(/([A-Za-z0-9]+)$/);
      const lastWord = lastWordMatch ? lastWordMatch[1] : lastChar;
      const offset = idx + trimmedRight.length - lastWord.length;
      candidates.push({
        category: "PUNCTUATION",
        severity: "WARNING",
        ruleId: "MISSING_TERMINAL_PUNCTUATION",
        originalText: lastWord,
        suggestion: `${lastWord}.`,
        explanation: `Paragraph ends without terminal punctuation. Add a period (or appropriate closing mark) after "${lastWord}".`,
        offset,
        length: lastWord.length,
        source: "rule",
      });
    }
  }

  // 3d. Missing space after punctuation (comma, semicolon, colon, period, exclamation, question mark)
  collectRegexIssues(
    text,
    /([,;:.!?])([A-Za-z])/g,
    (m) => {
      const punct = m[1];
      const nextLetter = m[2];
      const dotIdx = m.index;
      // Guard decimals, abbreviations (e.g., i.e., Ph.D., Ed.D.), URLs, emails, and ratios/times
      if (punct === "." || punct === ":") {
        const windowBefore = text.slice(Math.max(0, dotIdx - 12), dotIdx + 6);
        if (/https?:|www\.|@|\b(?:e\.g|i\.e|Ph\.D|Ed\.D|U\.S|S\.Y|M\.A|M\.S|B\.S|B\.A)\./i.test(windowBefore)) {
          return null;
        }
        if (punct === "." && isAbbreviationBeforeDot(text, dotIdx)) {
          return null;
        }
        if (
          punct === "." &&
          dotIdx > 0 &&
          /[A-Za-z]/.test(text[dotIdx - 1]) &&
          /\.(?:com|org|edu|gov|ph|net|io)\b/i.test(text.slice(dotIdx, dotIdx + 6))
        ) {
          return null;
        }
      }
      // Highlight just the punctuation mark so adjacent capitalization errors on the next word do not collide
      return {
        category: "PUNCTUATION",
        severity: "WARNING",
        ruleId: "MISSING_SPACE_AFTER_PUNCTUATION",
        originalText: punct,
        suggestion: `${punct} `,
        explanation: `Insert a space after "${punct}" before "${nextLetter}".`,
        offset: dotIdx,
        length: 1,
        source: "rule",
      };
    },
    candidates,
  );

  // 3e. Space before punctuation (" ,", " .", " ;", " :", " ?", " !")
  collectRegexIssues(
    text,
    /([A-Za-z0-9])([ \t]+)([,.;:!?])/g,
    (m) => ({
      category: "PUNCTUATION",
      severity: "WARNING",
      ruleId: "SPACE_BEFORE_PUNCTUATION",
      originalText: m[2],
      suggestion: "",
      explanation: `Remove the extra space before "${m[3]}".`,
      offset: m.index + m[1].length,
      length: m[2].length,
      source: "rule",
    }),
    candidates,
  );

  // 3f. Repeated punctuation (",,", ";;", "::", "..", "!!", "??") excluding standard ellipsis "..."
  collectRegexIssues(
    text,
    /([,;:!?])\1+|(?<!\.)\.\.(?!\.)/g,
    (m) => {
      const single = m[0][0];
      return {
        category: "PUNCTUATION",
        severity: "WARNING",
        ruleId: "REPEATED_PUNCTUATION",
        originalText: m[0],
        suggestion: single,
        explanation: `Repeated punctuation mark "${m[0]}". Use a single "${single}".`,
        offset: m.index,
        length: m[0].length,
        source: "rule",
      };
    },
    candidates,
  );

  // 3g. Excessive horizontal spacing between words on the same line
  collectRegexIssues(
    text,
    /([A-Za-z0-9,.;:!?])([ ]{2,})([A-Za-z0-9])/g,
    (m) => ({
      category: "PUNCTUATION",
      severity: "INFO",
      ruleId: "MULTIPLE_SPACES",
      originalText: m[2],
      suggestion: " ",
      explanation: `Multiple consecutive spaces detected. Use a single space between words.`,
      offset: m.index + m[1].length,
      length: m[2].length,
      source: "rule",
    }),
    candidates,
  );

  // -------------------------------------------------------------------------
  // 4. STYLE & ACADEMIC CLARITY
  // -------------------------------------------------------------------------

  // 4a. Informal slang / textspeak in formal graduate admission writing
  collectRegexIssues(
    text,
    /\b(gonna|wanna|gotta|kinda|sorta|dunno|ain't|btw|imo|imho|tbh|lol|omg|idk|pls|plz|thru|ur|u)\b/gi,
    (m) => {
      const word = m[1];
      const replacement = INFORMAL_SLANG_MAP[word.toLowerCase()];
      if (!replacement) return null;
      return {
        category: "STYLE",
        severity: "WARNING",
        ruleId: "INFORMAL_LANGUAGE",
        originalText: word,
        suggestion: replacement.startsWith("(")
          ? replacement
          : preserveCase(word, replacement),
        explanation: `"${word}" is too informal for graduate-level academic writing. Consider using "${replacement}".`,
        offset: m.index,
        length: word.length,
        source: "rule",
      };
    },
    candidates,
  );

  // 4b. Overly long / run-on sentence (> 48 words)
  for (const s of sentences) {
    if (s.wordCount > 48) {
      // Anchor on a concise leading phrase that avoids overlapping word-level errors
      const leading = text.slice(s.start, s.end).match(/^[^\s]+(?:\s+[^\s]+){0,2}/);
      const snippet = leading ? leading[0] : text.slice(s.start, Math.min(s.end, s.start + 30));
      candidates.push({
        category: "STYLE",
        severity: "INFO",
        ruleId: "LONG_SENTENCE",
        originalText: snippet,
        suggestion: "Consider splitting into two clearer sentences.",
        explanation: `This sentence contains ${s.wordCount} words. Breaking long sentences into shorter, structured clauses improves academic clarity.`,
        offset: s.start,
        length: snippet.length,
        source: "rule",
      });
    }
  }

  return mergeAndDeduplicateIssues(candidates);
}

const SEVERITY_RANK: Record<EssayGrammarSeverity, number> = {
  ERROR: 3,
  WARNING: 2,
  INFO: 1,
};

const CATEGORY_RANK: Record<EssayGrammarCategory, number> = {
  GRAMMAR: 4,
  SPELLING: 3,
  PUNCTUATION: 2,
  STYLE: 1,
};

/**
 * Sorts issues by character offset and removes overlapping duplicate spans,
 * prioritizing higher-severity and rule-grounded precision matches.
 */
export function mergeAndDeduplicateIssues(
  candidates: RawCandidateIssue[],
): EssayGrammarIssue[] {
  if (candidates.length === 0) return [];

  // Sort by priority (ERROR > WARNING > INFO, GRAMMAR/SPELLING > PUNCTUATION > STYLE, rule before llm)
  const prioritized = [...candidates].sort((a, b) => {
    const sevDiff = SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity];
    if (sevDiff !== 0) return sevDiff;
    const catDiff = CATEGORY_RANK[b.category] - CATEGORY_RANK[a.category];
    if (catDiff !== 0) return catDiff;
    if (a.source !== b.source) return a.source === "rule" ? -1 : 1;
    return a.offset - b.offset;
  });

  const accepted: RawCandidateIssue[] = [];
  for (const item of prioritized) {
    const itemEnd = item.offset + item.length;
    const overlaps = accepted.some((existing) => {
      const existingEnd = existing.offset + existing.length;
      return item.offset < existingEnd && existing.offset < itemEnd;
    });
    if (!overlaps) {
      accepted.push(item);
    }
  }

  // Final presentation order: chronological by offset
  accepted.sort((a, b) => a.offset - b.offset);

  return accepted.map((item, idx) => ({
    id: `issue-${idx + 1}`,
    ...item,
  }));
}

function extractPromptKeywords(promptText: string): string[] {
  const words = promptText.toLowerCase().match(/[a-z]{4,}/g) ?? [];
  const seen = new Set<string>();
  const keywords: string[] = [];
  for (const w of words) {
    if (!PROMPT_STOPWORDS.has(w) && !seen.has(w)) {
      seen.add(w);
      keywords.push(w);
    }
  }
  return keywords;
}

export function buildDeterministicEssayInsight(
  questionText: string,
  responseText: string,
  metrics: EssayGrammarMetrics,
  issues: EssayGrammarIssue[],
): EssayWritingInsight {
  if (!responseText.trim() || metrics.wordCount === 0) {
    return {
      grammarSummary:
        "No written essay response was submitted for grammar or mechanics analysis.",
      coherenceAndRelevance:
        "Prompt relevance and coherence cannot be assessed without a submitted response.",
    };
  }

  // 1. Grammar & Mechanics Summary
  let grammarSummary: string;
  if (issues.length === 0) {
    grammarSummary = `The response demonstrates clean grammar and writing mechanics across ${metrics.wordCount} word${metrics.wordCount === 1 ? "" : "s"} and ${metrics.sentenceCount} sentence${metrics.sentenceCount === 1 ? "" : "s"}, with no rule-based grammar, spelling, or punctuation errors detected.`;
  } else {
    const parts: string[] = [];
    if (metrics.categoryCounts.GRAMMAR > 0) {
      parts.push(
        `${metrics.categoryCounts.GRAMMAR} grammar`,
      );
    }
    if (metrics.categoryCounts.SPELLING > 0) {
      parts.push(
        `${metrics.categoryCounts.SPELLING} spelling`,
      );
    }
    if (metrics.categoryCounts.PUNCTUATION > 0) {
      parts.push(
        `${metrics.categoryCounts.PUNCTUATION} punctuation/mechanics`,
      );
    }
    if (metrics.categoryCounts.STYLE > 0) {
      parts.push(
        `${metrics.categoryCounts.STYLE} style/clarity`,
      );
    }
    const categorySummary = parts.join(", ");
    const coreErrors =
      metrics.categoryCounts.GRAMMAR +
      metrics.categoryCounts.SPELLING +
      metrics.categoryCounts.PUNCTUATION;
    const qualityTone =
      coreErrors === 0
        ? "clean grammar and spelling with minor style or clarity notes"
        : coreErrors <= 3
          ? "generally solid grammatical control with minor surface issues"
          : coreErrors <= 7
            ? "moderate grammatical control with noticeable recurring errors"
            : "frequent grammatical and mechanical issues requiring careful review";

    grammarSummary = `Across ${metrics.wordCount} words (${metrics.sentenceCount} sentences, averaging ${metrics.avgWordsPerSentence} words per sentence), the essay shows ${qualityTone}. Automated inspection flagged ${issues.length} item${issues.length === 1 ? "" : "s"} (${categorySummary}).`;
  }

  // 2. Coherence & Prompt Relevance
  const promptKeywords = extractPromptKeywords(questionText);
  const responseLower = responseText.toLowerCase();
  const matchedKeywords = promptKeywords.filter((kw) => {
    const stem = kw.length > 5 ? kw.slice(0, kw.length - 2) : kw;
    return responseLower.includes(stem);
  });

  const lengthNote =
    metrics.wordCount < 40
      ? "The response is relatively brief, which limits the depth of explanation."
      : metrics.paragraphCount >= 2
        ? `Ideas are structured across ${metrics.paragraphCount} paragraphs with a ${metrics.readabilityLabel.toLowerCase()} reading profile (${metrics.lexicalDiversity}% lexical diversity).`
        : `The response is written as a single paragraph (${metrics.wordCount} words) with a ${metrics.readabilityLabel.toLowerCase()} reading profile (${metrics.lexicalDiversity}% lexical diversity).`;

  const relevanceNote =
    promptKeywords.length > 0 && matchedKeywords.length > 0
      ? `The essay directly references key concepts from the prompt (such as ${matchedKeywords.slice(0, 4).join(", ")}).`
      : promptKeywords.length > 0
        ? "Few explicit keywords from the prompt appear in the response; the evaluator should verify topical alignment directly."
        : "Review the organization and clarity of ideas directly against the essay prompt.";

  return {
    grammarSummary,
    coherenceAndRelevance: `${relevanceNote} ${lengthNote}`,
  };
}

export function analyzeEssayDeterministically(
  questionText: string,
  responseText: string,
): DeterministicEssayAnalysis {
  const issues = detectDeterministicIssues(responseText);
  const metrics = computeEssayMetrics(responseText, issues);
  const insight = buildDeterministicEssayInsight(
    questionText,
    responseText,
    metrics,
    issues,
  );
  return { metrics, insight, issues };
}
