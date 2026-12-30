// The demo's stand-in for Claude: fixed word lists, no network.
// Each entry is [words, the start of a category name].
const WORDS: [RegExp, string][] = [
  [/uber eats|doordash|grubhub|chipotle|pizza|halal|mcdonald|starbucks|coffee|cafe|deli|dunkin|restaurant|lunch|dinner|breakfast|boba|taco|burger|sushi|bagel/i, "Eating"],
  [/grocer|trader joe|key food|whole foods|aldi|c-?town|supermarket|market\b/i, "Food"],
  [/\bmta\b|omny|metrocard|subway|\bbus\b|uber|lyft|citi ?bike|train|lirr/i, "Transportation"],
  [/textbook|tuition|bookstore|chegg|bmcc|cuny|school|printing/i, "School"],
  [/mint mobile|t-?mobile|verizon|at&t|phone/i, "Phone"],
  [/spotify|netflix|hulu|disney|apple\.com|icloud|youtube premium|prime\b|subscription|gym/i, "Subscriptions"],
  [/uniqlo|h&m|zara|nike|clothes|shoes|barber|haircut|sephora/i, "Clothing"],
  [/\bamc\b|cinema|movie|concert|steam|playstation|game|museum|bowling/i, "Fun"],
];

export function guessCategory(text: string, names: string[]) {
  const prefix = WORDS.find(([words]) => words.test(text))?.[1];
  return (prefix && names.find((n) => n.startsWith(prefix))) || null;
}
