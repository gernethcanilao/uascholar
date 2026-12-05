import 'server-only';
import { randomUUID } from 'node:crypto';
import { readUploadedFile, ValidationError } from './validation';
import { QUESTION_LIMITS, questionFieldName } from './question-types';

const QUESTION_COLUMNS = 'id, type, label, description, choices, is_required, min_value, max_value, sort_order, updated_at';

/** Application questions of one scholarship, in form order. RLS decides visibility. */
export async function getQuestions(supabase, scholarshipId) {
  const { data, error } = await supabase
    .from('application_questions')
    .select(QUESTION_COLUMNS)
    .eq('scholarship_id', scholarshipId)
    .order('sort_order')
    .order('created_at');
  if (error) throw error;
  return (data ?? []).map((question) => ({ ...question, choices: question.choices ?? [] }));
}

const isEmptyFile = (file) => !file || typeof file === 'string' || file.size === 0;

function readOne(formData, question) {
  const name = questionFieldName(question.id);
  const label = question.label;
  const missing = () => new ValidationError(`Please answer: ${label}`);

  if (question.type === 'checkboxes') {
    const picked = [...new Set(formData.getAll(name).filter((value) => typeof value === 'string'))];
    if (picked.some((value) => !question.choices.includes(value))) throw new ValidationError(`Invalid answer for: ${label}`);
    if (question.is_required && !picked.length) throw missing();
    // Keep the administrator's order of the choices.
    return picked.length ? question.choices.filter((choice) => picked.includes(choice)) : null;
  }

  const raw = formData.get(name);
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) {
    if (question.is_required) throw missing();
    return null;
  }

  switch (question.type) {
    case 'short_text':
    case 'long_text': {
      const max = question.type === 'short_text' ? QUESTION_LIMITS.shortAnswerLength : QUESTION_LIMITS.longAnswerLength;
      if (text.length > max) throw new ValidationError(`The answer to "${label}" must be ${max} characters or less.`);
      return text;
    }
    case 'number': {
      const value = Number(text);
      if (!Number.isFinite(value) || Math.abs(value) > 1e12) throw new ValidationError(`Please enter a valid number for: ${label}`);
      if (question.min_value != null && value < question.min_value) {
        throw new ValidationError(`The answer to "${label}" must be at least ${question.min_value}.`);
      }
      if (question.max_value != null && value > question.max_value) {
        throw new ValidationError(`The answer to "${label}" must be at most ${question.max_value}.`);
      }
      return value;
    }
    case 'date': {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
      const date = match ? new Date(Date.UTC(+match[1], +match[2] - 1, +match[3])) : null;
      if (!date || date.toISOString().slice(0, 10) !== text || +match[1] < 1900 || +match[1] > 2100) {
        throw new ValidationError(`Please enter a valid date for: ${label}`);
      }
      return text;
    }
    case 'dropdown':
    case 'multiple_choice':
      if (!question.choices.includes(text)) throw new ValidationError(`Invalid answer for: ${label}`);
      return text;
    default:
      throw new ValidationError(`Unsupported question: ${label}`);
  }
}

/**
 * Validates a submitted application form against the scholarship's CURRENT questions (never trusts the
 * browser's copy). Returns:
 *   answers: [{ questionId, label, type, value }]  stored (encrypted) with the application, so later edits
 *            to the form never change what this application shows
 *   files:   [{ documentId, documentType, file }]  uploads for file questions, saved after the application
 */
export async function readApplicationAnswers(formData, questions) {
  const answers = [];
  const files = [];

  for (const question of questions) {
    let value;
    if (question.type === 'file') {
      const upload = formData.get(questionFieldName(question.id));
      if (isEmptyFile(upload)) {
        if (question.is_required) throw new ValidationError(`Please upload: ${question.label}`);
        value = null;
      } else {
        const file = await readUploadedFile(upload, question.label);
        const documentId = randomUUID();
        files.push({ documentId, documentType: question.label, file });
        value = { documentId, fileName: file.fileName };
      }
    } else {
      value = readOne(formData, question);
    }
    answers.push({ questionId: question.id, label: question.label, type: question.type, value });
  }

  return { answers, files };
}

/** Values to re-fill the form after an error (files cannot be re-filled by browsers). */
export function pickAnswerValues(formData, questions) {
  const values = {};
  for (const question of questions) {
    if (question.type === 'file') continue;
    const name = questionFieldName(question.id);
    values[name] = question.type === 'checkboxes'
      ? formData.getAll(name).filter((value) => typeof value === 'string')
      : (typeof formData.get(name) === 'string' ? formData.get(name) : '');
  }
  return values;
}
