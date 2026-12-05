'use client';

import { useActionState } from 'react';
import { submitApplication } from '@/app/student/scholarships/[id]/apply/actions';
import SubmitButton from '@/components/SubmitButton/SubmitButton';
import FormMessage from '@/components/FormMessage/FormMessage';
import QuestionField from '@/components/QuestionField/QuestionField';
import { questionFieldName } from '@/lib/question-types';
import styles from './ApplicationForm.module.css';

const ACCEPTED_FILES = 'application/pdf,image/png,image/jpeg';

/**
 * Built from the scholarship's own settings:
 *   questions: application_questions rows (set up by its administrators under "Application form")
 *   documents: [{ id, title, details, is_required }] supporting documents (under "Manage requirements")
 */
export default function ApplicationForm({ scholarshipId, questions = [], documents = [] }) {
  const [state, formAction] = useActionState(submitApplication, null);
  const values = state?.values ?? {};

  return (
    <form action={formAction} className={styles.form}>
      <FormMessage state={state} />
      <input type="hidden" name="scholarshipId" value={scholarshipId} />

      {questions.length > 0 && (
        <section className={styles.section}>
          <h2>Application details</h2>
          {questions.map((question) => (
            <QuestionField key={question.id} question={question} value={values[questionFieldName(question.id)]} />
          ))}
        </section>
      )}

      {documents.length > 0 && (
        <section className={styles.section}>
          <h2>Supporting documents</h2>
          <p className={styles.hint}>PDF, PNG or JPG only, up to 5 MB each. Files are encrypted before storage.</p>
          {documents.map((document) => (
            <div key={document.id} className={styles.fileRow}>
              <label htmlFor={`document_${document.id}`}>
                {document.title}
                {!document.is_required && <span className={styles.optional}> (optional)</span>}
              </label>
              {document.details && <p className={styles.fileDetails}>{document.details}</p>}
              <input
                id={`document_${document.id}`}
                name={`document_${document.id}`}
                type="file"
                accept={ACCEPTED_FILES}
                required={document.is_required}
              />
            </div>
          ))}
        </section>
      )}

      <label className={styles.confirm}>
        <input type="checkbox" name="confirmEligibility" required />
        <span>I confirm that I meet the eligibility requirements and that all information I provided is true and correct.</span>
      </label>

      <div className={styles.actions}>
        <SubmitButton pendingText="Submitting...">Submit application</SubmitButton>
      </div>
    </form>
  );
}
