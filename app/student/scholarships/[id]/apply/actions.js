'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireStudent } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { encryptStudentData } from '@/app/_lib/aes-encryption';
import { saveEncryptedDocument } from '@/lib/documents';
import { isUuid, readUploadedFile, ValidationError } from '@/lib/validation';
import { toActionError } from '@/lib/actions';
import { getRequirements } from '@/lib/requirements';
import { getQuestions, readApplicationAnswers, pickAnswerValues } from '@/lib/application-questions';
import { getScholarshipStatus, describeScholarshipStatus, STATUS_COLUMNS } from '@/lib/scholarship-status';

/** A file input left empty arrives as an empty File (or nothing at all). */
const isEmptyFile = (file) => !file || typeof file === 'string' || file.size === 0;

export async function submitApplication(prevState, formData) {
  const { profile } = await requireStudent();
  const applicationId = randomUUID();
  let questions = [];

  try {
    const scholarshipId = formData.get('scholarshipId');
    if (!isUuid(scholarshipId)) throw new ValidationError('Invalid scholarship.');

    if (formData.get('confirmEligibility') !== 'on') {
      throw new ValidationError('Please confirm that you meet all eligibility requirements.');
    }

    const supabase = await createClient();
    const { data: scholarship } = await supabase
      .from('scholarships')
      .select(`id, name, is_active, ${STATUS_COLUMNS}`)
      .eq('id', scholarshipId)
      .maybeSingle();

    if (!scholarship?.is_active) throw new ValidationError('This scholarship is not accepting applications.');
    // Also enforced by the database (applications_insert policy).
    if (getScholarshipStatus(scholarship) !== 'open') {
      throw new ValidationError(`This scholarship is not accepting applications. ${describeScholarshipStatus(scholarship)}`);
    }

    // The scholarship's own questions and documents are read again here (never trusted from the form),
    // so a question or requirement changed after the page was opened is still enforced.
    // Everything, including every file, is validated BEFORE anything is saved.
    questions = await getQuestions(supabase, scholarship.id);
    const { answers, files } = await readApplicationAnswers(formData, questions);

    const { documents } = await getRequirements(supabase, scholarship.id);
    for (const document of documents) {
      const upload = formData.get(`document_${document.id}`);
      if (!document.is_required && isEmptyFile(upload)) continue;
      const file = await readUploadedFile(upload, document.title);
      files.push({ documentId: randomUUID(), documentType: document.title, file });
    }

    // Version 2 answers keep a copy of each question (label and type) next to the answer, so editing the
    // form later never changes this application. Version 1 (the old fixed questions) is a plain object.
    const submission = { version: 2, answers };

    const { error: insertError } = await supabase.from('applications').insert({
      id: applicationId,
      student_id: profile.id,
      scholarship_id: scholarship.id,
      form_data_encrypted: encryptStudentData(submission, profile.id),
    });

    if (insertError) {
      if (insertError.code === '23505') throw new ValidationError('You have already applied for this scholarship.');
      throw insertError;
    }

    for (const { documentId, documentType, file } of files) {
      await saveEncryptedDocument(supabase, { id: documentId, studentId: profile.id, applicationId, documentType, file });
    }

    await supabase.from('notifications').insert({
      user_id: profile.id,
      title: 'Application submitted',
      message: `Your application for ${scholarship.name} was received and is now pending review.`,
      link: `/student/applications/${applicationId}`,
    });
  } catch (error) {
    return {
      ...toActionError(error),
      values: pickAnswerValues(formData, questions),
    };
  }

  revalidatePath('/student', 'layout');
  redirect(`/student/applications/${applicationId}`);
}
