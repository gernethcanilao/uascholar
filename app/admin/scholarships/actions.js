'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin, requireSuperAdmin, canAccessScholarship } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { isUuid, readText, readLines, readChoice, readDate, slugify, ValidationError } from '@/lib/validation';
import { SCHOLARSHIP_CATEGORIES } from '@/lib/constants';
import { STATUS_MODES } from '@/lib/scholarship-status';
import { toActionError, pickFormValues } from '@/lib/actions';

// Every change below is recorded in the Scholarship Activity Log by a database trigger
// (see prisma/migrations/*_scholarship_management); nothing here writes the log.

const FORM_FIELDS = ['name', 'category', 'summary', 'benefits', 'applicationProcess', 'statusMode', 'opensOn', 'deadline', 'isActive'];

function readScholarshipForm(formData) {
  const name = readText(formData, 'name', { label: 'Name', required: true, max: 150 });
  const opensOn = readDate(formData, 'opensOn', { label: 'Opening date' });
  const deadline = readDate(formData, 'deadline', { label: 'Deadline' });
  if (opensOn && deadline && opensOn > deadline) {
    throw new ValidationError('The opening date must be on or before the deadline.');
  }

  const benefits = readLines(formData, 'benefits', { label: 'Benefits', maxItems: 30, maxLength: 500 });
  if (!benefits.length) throw new ValidationError('Add at least one benefit.');
  const applicationProcess = readLines(formData, 'applicationProcess', { label: 'Application process', maxItems: 30, maxLength: 500 });
  if (!applicationProcess.length) throw new ValidationError('Add at least one application process step.');

  return {
    name,
    slug: slugify(name),
    category: readChoice(formData, 'category', SCHOLARSHIP_CATEGORIES, { label: 'category' }),
    summary: readText(formData, 'summary', { label: 'Summary', required: true, max: 500 }),
    benefits,
    application_process: applicationProcess,
    status_mode: readChoice(formData, 'statusMode', STATUS_MODES, { label: 'status' }),
    opens_on: opensOn,
    deadline,
    is_active: formData.get('isActive') === 'on',
  };
}

function friendlyDbError(error) {
  if (error?.code === '23505') return new ValidationError('A scholarship with this name already exists.');
  if (error?.code === '23514') return new ValidationError('Please check the dates: the opening date must be on or before the deadline.');
  return error;
}

export async function createScholarship(prevState, formData) {
  await requireSuperAdmin();
  let id;

  try {
    const values = readScholarshipForm(formData);
    const supabase = await createClient();
    const { data, error } = await supabase.from('scholarships').insert(values).select('id').single();
    if (error) throw friendlyDbError(error);
    id = data.id;
  } catch (error) {
    return { ...toActionError(error), values: pickFormValues(formData, FORM_FIELDS) };
  }

  revalidatePath('/', 'layout');
  // Next step for a new scholarship: its eligibility requirements and supporting documents.
  redirect(`/admin/scholarships/${id}/requirements?created=1`);
}

export async function updateScholarship(prevState, formData) {
  const { profile } = await requireAdmin();
  const id = formData.get('id');

  try {
    if (!isUuid(id)) throw new ValidationError('Invalid scholarship.');
    // App-level check first; RLS (can_manage_scholarship) enforces the same rule in the database.
    if (!(await canAccessScholarship(profile, id))) {
      throw new ValidationError('You do not have permission to edit this scholarship.');
    }
    const values = readScholarshipForm(formData);

    const supabase = await createClient();
    const { data, error } = await supabase.from('scholarships').update(values).eq('id', id).select('id');
    if (error) throw friendlyDbError(error);
    if (!data?.length) throw new ValidationError('You do not have permission to edit this scholarship.');
  } catch (error) {
    return { ...toActionError(error), values: pickFormValues(formData, FORM_FIELDS) };
  }

  revalidatePath('/', 'layout');
  return { success: 'Scholarship saved. Students now see the updated information.' };
}

export async function deleteScholarship(formData) {
  await requireSuperAdmin();
  const id = formData.get('id');
  if (!isUuid(id)) return;

  const supabase = await createClient();
  const { error } = await supabase.from('scholarships').delete().eq('id', id);

  if (error?.code === '23503') {
    // Scholarship already has applications: hide it instead of destroying student records.
    await supabase.from('scholarships').update({ is_active: false }).eq('id', id);
  } else if (error) {
    console.error('Delete scholarship failed:', error.message);
  }

  revalidatePath('/', 'layout');
}
