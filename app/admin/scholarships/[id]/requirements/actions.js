'use server';

import { revalidatePath } from 'next/cache';
import { requireScholarshipManager } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { isUuid, readText, readChoice, ValidationError } from '@/lib/validation';
import { REQUIREMENT_KINDS } from '@/lib/constants';
import { toActionError, pickFormValues } from '@/lib/actions';

// Permissions are checked here AND by RLS on scholarship_requirements (can_manage_scholarship).
// Every change is recorded in the Scholarship Activity Log by a database trigger.

const MAX_PER_KIND = 50;
const KINDS = Object.keys(REQUIREMENT_KINDS);
const FIELDS = ['title', 'details', 'isRequired'];

async function authorize(formData) {
  const scholarshipId = formData.get('scholarshipId');
  await requireScholarshipManager(scholarshipId);
  return scholarshipId;
}

function readRequirement(formData) {
  return {
    title: readText(formData, 'title', { label: 'Requirement', required: true, max: 300 }),
    details: readText(formData, 'details', { label: 'Instructions', max: 2000 }),
    is_required: formData.get('isRequired') === 'on',
  };
}

function refresh() {
  revalidatePath('/', 'layout');
}

export async function addRequirement(prevState, formData) {
  try {
    const scholarshipId = await authorize(formData);
    const kind = readChoice(formData, 'kind', KINDS, { label: 'requirement type' });
    const values = readRequirement(formData);

    const supabase = await createClient();
    const { data: existing, error: listError } = await supabase
      .from('scholarship_requirements')
      .select('sort_order')
      .eq('scholarship_id', scholarshipId)
      .eq('kind', kind);
    if (listError) throw listError;
    if (existing.length >= MAX_PER_KIND) {
      throw new ValidationError(`A scholarship can have at most ${MAX_PER_KIND} items of this type.`);
    }
    const nextOrder = Math.max(0, ...existing.map((row) => row.sort_order)) + 1;

    const { error } = await supabase
      .from('scholarship_requirements')
      .insert({ ...values, scholarship_id: scholarshipId, kind, sort_order: nextOrder });
    if (error) throw error;

    refresh();
    return { success: `Added "${values.title}".` };
  } catch (error) {
    return { ...toActionError(error), values: pickFormValues(formData, FIELDS) };
  }
}

export async function updateRequirement(prevState, formData) {
  try {
    const scholarshipId = await authorize(formData);
    const id = formData.get('id');
    if (!isUuid(id)) throw new ValidationError('Invalid requirement.');
    const values = readRequirement(formData);

    const supabase = await createClient();
    const { data, error } = await supabase
      .from('scholarship_requirements')
      .update(values)
      .eq('id', id)
      .eq('scholarship_id', scholarshipId)
      .select('id');
    if (error) throw error;
    if (!data?.length) throw new ValidationError('This requirement no longer exists. Refresh the page.');

    refresh();
    return { success: 'Saved.' };
  } catch (error) {
    return { ...toActionError(error), values: pickFormValues(formData, FIELDS) };
  }
}

export async function removeRequirement(prevState, formData) {
  try {
    const scholarshipId = await authorize(formData);
    const id = formData.get('id');
    if (!isUuid(id)) throw new ValidationError('Invalid requirement.');

    const supabase = await createClient();
    const { data, error } = await supabase
      .from('scholarship_requirements')
      .delete()
      .eq('id', id)
      .eq('scholarship_id', scholarshipId)
      .select('id');
    if (error) throw error;
    if (!data?.length) throw new ValidationError('This requirement no longer exists. Refresh the page.');

    refresh();
    return { success: 'Removed.' };
  } catch (error) {
    return toActionError(error);
  }
}
