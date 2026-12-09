// Curated core-topic summary per subject (WAEC / NECO / JAMB). Not the full
// official syllabus — just the topics a study plan must touch before the exam.

export const SYLLABUS: Record<string, string[]> = {
  Mathematics: [
    "Number bases", "Indices and logarithms", "Surds", "Sets and Venn diagrams",
    "Linear equations", "Quadratic equations", "Simultaneous equations", "Inequalities",
    "Variation", "Sequences and series", "Plane geometry", "Mensuration",
    "Trigonometry", "Bearings and distances", "Coordinate geometry", "Statistics",
    "Probability", "Differentiation basics",
  ],
  "English Language": [
    "Comprehension", "Summary writing", "Lexis and structure", "Concord",
    "Tenses", "Vowels and consonants", "Stress and intonation", "Essay writing",
    "Letter writing", "Idioms and figures of speech", "Synonyms and antonyms",
  ],
  Physics: [
    "Measurements and units", "Motion", "Newton's laws", "Work, energy and power",
    "Machines", "Heat and temperature", "Gas laws", "Waves", "Light and optics",
    "Sound", "Electrostatics", "Current electricity", "Magnetism",
    "Electromagnetic induction", "Atomic and nuclear physics",
  ],
  Chemistry: [
    "Atomic structure", "Periodic table", "Chemical bonding", "Stoichiometry and the mole",
    "States of matter and gas laws", "Acids, bases and salts", "Redox reactions",
    "Electrolysis", "Rates of reaction", "Chemical equilibrium", "Energy changes",
    "Hydrocarbons", "Functional groups in organic chemistry", "Metals and their compounds",
    "Non-metals", "Water and solubility",
  ],
  Biology: [
    "Cell structure", "Classification of living things", "Nutrition in plants",
    "Nutrition in animals", "Transport systems", "Respiration", "Excretion",
    "Support and movement", "Reproduction", "Genetics and heredity", "Evolution",
    "Ecology", "Nervous and hormonal coordination", "Diseases and health",
  ],
  Economics: [
    "Basic economic concepts", "Demand and supply", "Elasticity", "Theory of production",
    "Market structures", "National income", "Money and inflation", "Banking",
    "Public finance", "International trade", "Population and labour",
    "Economic development and planning",
  ],
  Government: [
    "Basic concepts of government", "Constitutions", "Arms of government",
    "Separation of powers", "Political parties", "Electoral systems", "Pre-colonial systems",
    "Colonial administration in Nigeria", "Nigerian constitutional development",
    "Federalism", "Military rule", "International organisations",
  ],
  "Literature-in-English": [
    "Literary terms", "Figures of speech", "Prose set texts", "Drama set texts",
    "Poetry set texts", "African poetry", "Non-African poetry", "Unseen poetry",
  ],
};

const GENERIC = [
  "Core definitions and key terms", "Major topic 1 review", "Major topic 2 review",
  "Major topic 3 review", "Past-question patterns", "Essay / theory answers",
];

export function topicsFor(subject: string): string[] {
  return SYLLABUS[subject] ?? GENERIC;
}
