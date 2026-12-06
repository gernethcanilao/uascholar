/**
 * Name helpers shared by the browser (forms) and the server (actions, layouts).
 */

// Accepted name suffixes: Jr., Sr. and Roman numerals II to X (with or without a trailing dot).
const SUFFIX_PATTERN = /^(jr|sr|ii|iii|iv|v|vi|vii|viii|ix|x)\.?$/i;

export const SUFFIX_EXAMPLES = 'Jr., Sr., II, III, IV';

/**
 * Proper name case: "mARY aVELAINE" -> "Mary Avelaine".
 * Every word (also after a hyphen or apostrophe) starts with a capital; the rest is lowercase.
 */
export function formatPersonName(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/(^|[\s'-])(\p{L})/gu, (_, separator, letter) => separator + letter.toUpperCase());
}

/**
 * Normalizes a suffix: "jr" -> "Jr.", "iii" -> "III".
 * Returns '' when empty and null when it is not an accepted suffix.
 */
export function normalizeSuffix(value) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  const match = text.match(SUFFIX_PATTERN);
  if (!match) return null;
  const word = match[1].toLowerCase();
  if (word === 'jr') return 'Jr.';
  if (word === 'sr') return 'Sr.';
  return word.toUpperCase();
}

/**
 * Normalizes a middle initial: "d" -> "D.", "d c" / "D.C" -> "D.C." (up to 3 letters).
 * Returns '' when empty and null when it is not an initial (e.g. a full middle name).
 */
export const MIDDLE_INITIAL_ERROR = 'Enter only your middle initial, e.g., D. (or leave it blank).';

export function normalizeMiddleInitial(value) {
  const letters = String(value ?? '').replace(/[\s.]+/g, '');
  if (!letters) return '';
  if (!/^\p{L}{1,3}$/u.test(letters)) return null;
  return [...letters].map((letter) => `${letter.toUpperCase()}.`).join('');
}

const initialKey = (word) => String(word ?? '').replace(/\./g, '').toUpperCase();

/**
 * "Juan", "Dela Cruz", "Jr.", "D." -> "Juan D. Dela Cruz Jr." (empty parts are left out).
 * The middle initial is skipped when the first or last name already holds it as a separate word
 * (e.g. first name "Juan D."), so it never appears twice.
 */
export function composeFullName(firstName, lastName, suffix = '', middleInitial = '') {
  const clean = (part) => String(part ?? '').trim();
  const first = clean(firstName);
  const last = clean(lastName);
  let middle = clean(middleInitial);
  if (middle) {
    const key = initialKey(middle);
    const firstWords = first.split(/\s+/);
    const repeated = firstWords.length > 1 && initialKey(firstWords[firstWords.length - 1]) === key;
    if (repeated || initialKey(last.split(/\s+/)[0]) === key) middle = '';
  }
  return [first, middle, last, clean(suffix)].filter(Boolean).join(' ');
}

/**
 * Avatar initials from the first and last name, never the suffix.
 * When only a full name is known, its last word is used as the last name unless it is a suffix.
 * `fallback` (e.g. the email) gives one letter when no name is available.
 */
export function getInitials({ firstName = '', lastName = '', fullName = '', fallback = '' } = {}) {
  const first = String(firstName ?? '').trim();
  const last = String(lastName ?? '').trim();
  if (first || last) return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase();

  const parts = String(fullName ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length > 1 && SUFFIX_PATTERN.test(parts[parts.length - 1])) parts.pop();
  if (parts.length) {
    return `${parts[0].charAt(0)}${parts.length > 1 ? parts[parts.length - 1].charAt(0) : ''}`.toUpperCase();
  }

  const other = String(fallback ?? '').trim();
  return other ? other.charAt(0).toUpperCase() : '?';
}
