'use server';

import { revalidatePath } from 'next/cache';
import { requireScholarshipManager } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { isUuid, readText, readChoice, readLines, ValidationError } from '@/lib/validation';
import { QUESTION_TYPE_VALUES, CHOICE_TYPES, QUESTION_LIMITS } from '@/lib/question-types';
import { toActionError, pickFormValues } from '@/lib/actions';

// Who may change a scholarship's application form: administrators who can manage that scholarship
// (requireScholarshipManager here, and RLS policy can_manage_scholarship on application_questions).
// Students can only read the questions. Every change is recorded in the Scholarship Activity Log by a
// database trigger. Submitted applications keep their own copy of the questions and are never changed.

// stamp: changes on every result so the form fields re-mount (the field type selector keeps state).
const FIELDS = ['type', 'label', 'description', 'choices', 'minValue', 'maxValue', 'isRequired'];

function readOptionalNumber(formData, field, label) {
  const text = readText(formData, field, { label, max: 20 });
  if (!text) return null;
  const value = Number(text);
  if (!Number.isFinite(value) || Math.abs(value) > 1e12) throw new ValidationError(`${label} must be a number.`);
  return value;
}

function readQuestion(formData) {
  const type = readChoice(formData, 'type', QUESTION_TYPE_VALUES, { label: 'field type' });
  const question = {
    type,
    label: readText(formData, 'label', { label: 'Question', required: true, max: QUESTION_LIMITS.labelLength }),
    description: readText(formData, 'description', { label: 'Instructions', max: QUESTION_LIMITS.descriptionLength }),
    is_required: formData.get('isRequired') === 'on',
    choices: [],
    min_value: null,
    max_value: null,
  };

  if (CHOICE_TYPES.includes(type)) {
    const choices = readLines(formData, 'choices', {
      label: 'Choices', maxItems: QUESTION_LIMITS.choices, maxLength: QUESTION_LIMITS.choiceLength,
    });
    const minimum = type === 'checkboxes' ? 1 : 2;
    if (choices.length < minimum) {
      throw new ValidationError(minimum === 1 ? 'Add at least one choice.' : 'Add at least two choices (one per line).');
    }
    if (new Set(choices.map((choice) => choice.toLowerCase())).size !== choices.length) {
      throw new ValidationError('Each choice must be different.');
    }
    question.choices = choices;
  }

  if (type === 'number') {
    question.min_value = readOptionalNumber(formData, 'minValue', 'Minimum value');
    question.max_value = readOptionalNumber(formData, 'maxValue', 'Maximum value');
    if (question.min_value != null && question.max_value != null && question.min_value > question.max_value) {
      throw new ValidationError('The minimum value must not be greater than the maximum value.');
    }
  }

  return question;
}

async function authorize(formData) {
  const scholarshipId = formData.get('scholarshipId');
  await requireScholarshipManager(scholarshipId);
  return scholarshipId;
}

function readQuestionId(formData) {
  const id = formData.get('id');
  if (!isUuid(id)) throw new ValidationError('Invalid question.');
  return id;
}

const NOT_FOUND = 'This question no longer exists. Refresh the page.';

function refresh() {
  revalidatePath('/', 'layout');
}

export async function addQuestion(prevState, formData) {
  try {
    const scholarshipId = await authorize(formData);
    const values = readQuestion(formData);

    const supabase = await createClient();
    const { data: existing, error: listError } = await supabase
      .from('application_questions')
      .select('sort_order')
      .eq('scholarship_id', scholarshipId);
    if (listError) throw listError;
    if (existing.length >= QUESTION_LIMITS.questionsPerScholarship) {
      throw new ValidationError(`An application form can have at most ${QUESTION_LIMITS.questionsPerScholarship} questions.`);
    }
    const nextOrder = Math.max(0, ...existing.map((row) => row.sort_order)) + 1;

    const { error } = await supabase
      .from('application_questions')
      .insert({ ...values, scholarship_id: scholarshipId, sort_order: nextOrder });
    if (error) throw error;

    refresh();
    return { success: `Added "${values.label}".`, stamp: Date.now() };
  } catch (error) {
    return { ...toActionError(error), values: pickFormValues(formData, FIELDS), stamp: Date.now() };
  }
}

export async function updateQuestion(prevState, formData) {
  try {
    const scholarshipId = await authorize(formData);
    const id = readQuestionId(formData);
    const values = readQuestion(formData);

    const supabase = await createClient();
    const { data, error } = await supabase
      .from('application_questions')
      .update(values)
      .eq('id', id)
      .eq('scholarship_id', scholarshipId)
      .select('id');
    if (error) throw error;
    if (!data?.length) throw new ValidationError(NOT_FOUND);

    refresh();
    return { success: 'Saved.', stamp: Date.now() };
  } catch (error) {
    return { ...toActionError(error), values: pickFormValues(formData, FIELDS), stamp: Date.now() };
  }
}

export async function removeQuestion(prevState, formData) {
  try {
    const scholarshipId = await authorize(formData);
    const id = readQuestionId(formData);

    const supabase = await createClient();
    const { data, error } = await supabase
      .from('application_questions')
      .delete()
      .eq('id', id)
      .eq('scholarship_id', scholarshipId)
      .select('id');
    if (error) throw error;
    if (!data?.length) throw new ValidationError(NOT_FOUND);

    refresh();
    return { success: 'Removed.' };
  } catch (error) {
    return toActionError(error);
  }
}

/** Moves a question one place up or down (renumbers the form so the order is always well defined). */
export async function moveQuestion(prevState, formData) {
  try {
    const scholarshipId = await authorize(formData);
    const id = readQuestionId(formData);
    const direction = readChoice(formData, 'direction', ['up', 'down'], { label: 'direction' });

    const supabase = await createClient();
    const { data: rows, error } = await supabase
      .from('application_questions')
      .select('id, sort_order')
      .eq('scholarship_id', scholarshipId)
      .order('sort_order')
      .order('created_at');
    if (error) throw error;

    const ids = rows.map((row) => row.id);
    const from = ids.indexOf(id);
    if (from === -1) throw new ValidationError(NOT_FOUND);
    const to = direction === 'up' ? from - 1 : from + 1;
    if (to < 0 || to >= ids.length) return null;
    [ids[from], ids[to]] = [ids[to], ids[from]];

    // Only rows whose position changed are written.
    const updates = ids
      .map((questionId, index) => ({ questionId, order: index + 1 }))
      .filter(({ questionId, order }) => rows.find((row) => row.id === questionId).sort_order !== order);
    for (const { questionId, order } of updates) {
      const { error: updateError } = await supabase
        .from('application_questions')
        .update({ sort_order: order })
        .eq('id', questionId)
        .eq('scholarship_id', scholarshipId);
      if (updateError) throw updateError;
    }

    refresh();
    return null;
  } catch (error) {
    return toActionError(error);
  }
}
