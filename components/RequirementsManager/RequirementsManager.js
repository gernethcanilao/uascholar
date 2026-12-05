'use client';

import { useActionState } from 'react';
import { addRequirement, updateRequirement, removeRequirement } from '@/app/admin/scholarships/[id]/requirements/actions';
import SubmitButton from '@/components/SubmitButton/SubmitButton';
import ConfirmButton from '@/components/ConfirmButton/ConfirmButton';
import FormMessage from '@/components/FormMessage/FormMessage';
import styles from './RequirementsManager.module.css';

/** Title, instructions and required/optional fields shared by the add and edit forms. */
function RequirementFields({ idPrefix, values, titleLabel }) {
  return (
    <>
      <div>
        <label htmlFor={`${idPrefix}-title`}>{titleLabel}</label>
        <input id={`${idPrefix}-title`} name="title" required maxLength={300} defaultValue={values.title} />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-details`}>Instructions or details (optional)</label>
        <textarea id={`${idPrefix}-details`} name="details" rows={2} maxLength={2000} defaultValue={values.details} />
      </div>
      <label className={styles.checkbox}>
        <input type="checkbox" name="isRequired" defaultChecked={values.isRequired === 'on'} />
        <span>Required (untick to mark as optional)</span>
      </label>
    </>
  );
}

function RequirementItem({ scholarshipId, item, position, titleLabel }) {
  const [saveState, saveAction] = useActionState(updateRequirement, null);
  const [removeState, removeAction] = useActionState(removeRequirement, null);

  const values = saveState?.values ?? {
    title: item.title,
    details: item.details,
    isRequired: item.is_required ? 'on' : '',
  };

  return (
    <li className={styles.item}>
      <div className={styles.itemHeader}>
        <span className={styles.position}>{position}</span>
        <span className={item.is_required ? styles.required : styles.optional}>
          {item.is_required ? 'Required' : 'Optional'}
        </span>
      </div>

      <FormMessage state={saveState} />
      <FormMessage state={removeState} />

      {/* key: after a save the fields re-mount with the saved values */}
      <form key={item.updated_at} action={saveAction} className={styles.form}>
        <input type="hidden" name="scholarshipId" value={scholarshipId} />
        <input type="hidden" name="id" value={item.id} />
        <RequirementFields idPrefix={item.id} values={values} titleLabel={titleLabel} />
        <div className={styles.itemActions}>
          <SubmitButton variant="outline" pendingText="Saving...">Save changes</SubmitButton>
        </div>
      </form>

      <form action={removeAction} className={styles.removeForm}>
        <input type="hidden" name="scholarshipId" value={scholarshipId} />
        <input type="hidden" name="id" value={item.id} />
        <ConfirmButton message={`Permanently remove "${item.title}"? Students will no longer see it. Applications already submitted are not affected.`}>
          Remove
        </ConfirmButton>
      </form>
    </li>
  );
}

function AddRequirementForm({ scholarshipId, kind, titleLabel, addLabel }) {
  const [state, formAction] = useActionState(addRequirement, null);
  // After an error, keep what was typed; after a success, start empty (required by default).
  const values = state?.error ? state.values : { title: '', details: '', isRequired: 'on' };

  return (
    <form action={formAction} className={`${styles.form} ${styles.addForm}`}>
      <h3 className={styles.addTitle}>{addLabel}</h3>
      <FormMessage state={state} />
      <input type="hidden" name="scholarshipId" value={scholarshipId} />
      <input type="hidden" name="kind" value={kind} />
      <RequirementFields key={state?.success ?? 'add'} idPrefix={`new-${kind}`} values={values} titleLabel={titleLabel} />
      <div className={styles.itemActions}>
        <SubmitButton pendingText="Adding...">{addLabel}</SubmitButton>
      </div>
    </form>
  );
}

/** One section (eligibility requirements or supporting documents) of the Manage Requirements page. */
export default function RequirementsManager({ scholarshipId, kind, items, title, description, titleLabel, addLabel, emptyText }) {
  return (
    <section className={styles.section}>
      <h2>{title}</h2>
      <p className={styles.description}>{description}</p>

      {items.length ? (
        <ol className={styles.list}>
          {items.map((item, index) => (
            <RequirementItem key={item.id} scholarshipId={scholarshipId} item={item} position={index + 1} titleLabel={titleLabel} />
          ))}
        </ol>
      ) : (
        <p className={styles.empty}>{emptyText}</p>
      )}

      <AddRequirementForm scholarshipId={scholarshipId} kind={kind} titleLabel={titleLabel} addLabel={addLabel} />
    </section>
  );
}
