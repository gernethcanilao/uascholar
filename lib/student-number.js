/**
 * Student number normalization (shared by the profile form and the uniqueness check).
 *
 * normalizeStudentNumber: the value that is saved. Unicode is NFKC-normalized (full-width digits
 * become 0-9) and all whitespace is removed, e.g. " 2021 00123 " -> "202100123". Student numbers
 * never contain spaces, so valid numbers are saved exactly as typed.
 *
 * studentNumberKey: what is compared for uniqueness. Same as above but case-insensitive, so
 * "ua-2021-001" and "UA-2021-001" count as the same student number.
 */
export function normalizeStudentNumber(value) {
  return String(value ?? '').normalize('NFKC').replace(/\s+/g, '');
}

export function studentNumberKey(value) {
  return normalizeStudentNumber(value).toUpperCase();
}

export const DUPLICATE_STUDENT_NUMBER_MESSAGE =
  'This student number is already registered. Please use your own student number or contact the administrator if you believe this is an error.';
