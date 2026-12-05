'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import { SCHOLARSHIP_CATEGORIES } from '@/lib/constants';
import { STATUS_MODE_OPTIONS } from '@/lib/scholarship-status';
import SubmitButton from '@/components/SubmitButton/SubmitButton';
import FormMessage from '@/components/FormMessage/FormMessage';
import styles from './ScholarshipForm.module.css';

const toLines = (items) => (items ?? []).join('\n');

/**
 * Used for both "Add" and "Edit". `action` is a Server Action passed from the page.
 * Eligibility requirements and supporting documents are managed separately (Manage requirements).
 */
export default function ScholarshipForm({ action, scholarship, submitLabel }) {
  const [state, formAction] = useActionState(action, null);

  // After an error, show what the admin typed; otherwise show the saved scholarship.
  const values = state?.values ?? {
    name: scholarship?.name ?? '',
    category: scholarship?.category ?? '',
    summary: scholarship?.summary ?? '',
    benefits: toLines(scholarship?.benefits),
    applicationProcess: toLines(scholarship?.application_process),
    statusMode: scholarship?.status_mode ?? 'auto',
    opensOn: scholarship?.opens_on ?? '',
    deadline: scholarship?.deadline ?? '',
    isActive: scholarship ? (scholarship.is_active ? 'on' : '') : 'on',
  };

  return (
    // key: after a successful save the form re-mounts with the freshly saved values.
    <form key={scholarship?.updated_at ?? 'new'} action={formAction} className={styles.form}>
      <FormMessage state={state} />
      {scholarship && <input type="hidden" name="id" value={scholarship.id} />}

      <fieldset className={styles.fieldset}>
        <legend>Scholarship information</legend>

        <div className={styles.grid}>
          <div className={styles.wide}>
            <label htmlFor="name">Name</label>
            <input id="name" name="name" required maxLength={150} defaultValue={values.name} />
          </div>
          <div>
            <label htmlFor="category">Category</label>
            <select id="category" name="category" required defaultValue={values.category}>
              <option value="" disabled>Select category</option>
              {SCHOLARSHIP_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="summary">Description (short summary)</label>
          <textarea id="summary" name="summary" rows={3} required maxLength={500} defaultValue={values.summary} />
        </div>

        <p className={styles.hint}>For the lists below, write one item per line.</p>

        <div className={styles.grid}>
          <div>
            <label htmlFor="benefits">Benefits</label>
            <textarea id="benefits" name="benefits" rows={6} required defaultValue={values.benefits} />
          </div>
          <div>
            <label htmlFor="applicationProcess">Application process (steps)</label>
            <textarea id="applicationProcess" name="applicationProcess" rows={6} required defaultValue={values.applicationProcess} />
          </div>
        </div>

        {scholarship ? (
          <p className={styles.note}>
            Eligibility requirements and supporting documents are edited on the{' '}
            <Link href={`/admin/scholarships/${scholarship.id}/requirements`}>Manage requirements</Link> page.
          </p>
        ) : (
          <p className={styles.note}>
            After creating the scholarship you will add its eligibility requirements and supporting documents.
          </p>
        )}
      </fieldset>

      <fieldset className={styles.fieldset}>
        <legend>Status and dates</legend>

        <div>
          <label htmlFor="statusMode">Application status</label>
          <select id="statusMode" name="statusMode" required defaultValue={values.statusMode}>
            {STATUS_MODE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <p className={styles.help}>
            Automatic shows <strong>Upcoming</strong> before the opening date, <strong>Open for Applications</strong> until
            the deadline, then <strong>Closed</strong>. Any other choice is kept as you set it and is never changed by
            the dates, so use <strong>Temporarily Unavailable</strong> to pause applications.
          </p>
        </div>

        <div className={styles.grid}>
          <div>
            <label htmlFor="opensOn">Opening date (optional)</label>
            <input id="opensOn" name="opensOn" type="date" defaultValue={values.opensOn} />
          </div>
          <div>
            <label htmlFor="deadline">Application deadline (optional)</label>
            <input id="deadline" name="deadline" type="date" defaultValue={values.deadline} />
          </div>
        </div>

        <label className={styles.checkbox}>
          <input type="checkbox" name="isActive" defaultChecked={values.isActive === 'on'} />
          <span>Listed (visible to students). Unlisted scholarships are hidden and cannot receive applications.</span>
        </label>
      </fieldset>

      <div className={styles.actions}>
        <SubmitButton pendingText="Saving...">{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}
