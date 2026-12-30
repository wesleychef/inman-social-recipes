/** Text clean-up used for searching, matching and making ids. */

/** Removes accents, so "jalapeño" and "jalapeno" compare equal. */
function stripAccents(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/**
 * Reduces text to a form where spelling variants match: lower case, no accents or
 * punctuation, common kitchen misspellings fixed and plurals made singular.
 */
export function normalizeText(text: string): string {
  return (
    stripAccents(String(text))
      .toLowerCase()
      .replace(/[^a-z0-9./ ]+/g, " ")
      // Keep the dot in "0.33" but drop it at the end of a word.
      .replace(/\.(?!\d)/g, " ")
      // The many ways people (and microphones) spell "filet mignon".
      .replace(/\b(fillets?|filets|filles?|filay)\b/g, "filet")
      .replace(/\bmignons?\b|\bminion\b/g, "mignon")
      // Plurals: "potatoes" to "potato", then "carrots" to "carrot".
      .replace(/\b(\w{3,})oes\b/g, "$1o")
      .replace(/\b(\w{3,}[^s\W])s\b/g, "$1")
      .replace(/\s+/g, " ")
      .trim()
  );
}

/** Splits normalized text into words. Blank text gives an empty list. */
export function toWords(text: string): string[] {
  return normalizeText(text).split(" ").filter(Boolean);
}

/** True when every search word starts some word in the text. */
export function matchesSearch(text: string, search: string): boolean {
  const words = toWords(text);
  return toWords(search).every((term) => words.some((word) => word.startsWith(term)));
}

/** True when the normalized search appears anywhere in the text, even mid-word. */
export function containsSearch(text: string, search: string): boolean {
  return normalizeText(text).includes(normalizeText(search));
}

/** "Sour cream, cultured" becomes "sour-cream-cultured". */
export function slugify(text: string): string {
  return stripAccents(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** A unique id that still says what it is, such as "house-marinara-3f9c12ab". */
export function createReadableId(name: string): string {
  const slug = slugify(name).slice(0, 30) || "item";
  const randomSuffix = crypto.randomUUID().slice(0, 8);
  return `${slug}-${randomSuffix}`;
}

/** Joins a list for a sentence: "salt", "salt, pepper". */
export function joinNames(names: Iterable<string>): string {
  return [...names].filter(Boolean).join(", ");
}
