/**
 * Field types of customizable application questions (application_questions.type).
 * Safe to import in the browser (used by the form builder and the student form).
 */
export const QUESTION_TYPES = [
  { value: 'short_text', label: 'Short answer' },
  { value: 'long_text', label: 'Long answer (paragraph)' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'dropdown', label: 'Dropdown (one answer)' },
  { value: 'multiple_choice', label: 'Multiple choice (one answer)' },
  { value: 'checkboxes', label: 'Checkboxes (one or more answers)' },
  { value: 'file', label: 'File upload (PDF, PNG or JPG)' },
];

export const QUESTION_TYPE_VALUES = QUESTION_TYPES.map((type) => type.value);
export const QUESTION_TYPE_LABELS = Object.fromEntries(QUESTION_TYPES.map((type) => [type.value, type.label]));

/** Types whose answers come from a list of choices. */
export const CHOICE_TYPES = ['dropdown', 'multiple_choice', 'checkboxes'];

export const QUESTION_LIMITS = {
  questionsPerScholarship: 50,
  labelLength: 300,
  descriptionLength: 2000,
  choices: 50,
  choiceLength: 200,
  shortAnswerLength: 500,
  longAnswerLength: 5000,
};

/** Form field name of a question on the student application form. */
export const questionFieldName = (questionId) => `q_${questionId}`;
