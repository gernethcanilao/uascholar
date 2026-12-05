'use client';

import { useActionState, useState } from 'react';
import { addQuestion, updateQuestion, removeQuestion, moveQuestion } from '@/app/admin/scholarships/[id]/form/actions';
import { QUESTION_TYPES, QUESTION_TYPE_LABELS, CHOICE_TYPES, QUESTION_LIMITS } from '@/lib/question-types';
import SubmitButton from '@/components/SubmitButton/SubmitButton';
import ConfirmButton from '@/components/ConfirmButton/ConfirmButton';
import FormMessage from '@/components/FormMessage/FormMessage';
import styles from './QuestionsManager.module.css';

const toFormValues = (question) => ({
  type: question.type,
  label: question.label,
  description: question.description,
  choices: (question.choices ?? []).join('\n'),
  minValue: question.min_value ?? '',
  maxValue: question.max_value ?? '',
  isRequired: question.is_required ? 'on' : '',
});

const EMPTY = { type: 'short_text', label: '', description: '', choices: '', minValue: '', maxValue: '', isRequired: 'on' };

/** Fields shared by the add and edit forms. Choices / number range appear only for the types that use them. */
function QuestionFields({ idPrefix, values }) {
  const [type, setType] = useState(values.type);
  const field = (name) => `${idPrefix}-${name}`;

  return (
    <>
      <div className={styles.grid}>
        <div>
          <label htmlFor={field('label')}>Question</label>
          <input id={field('label')} name="label" required maxLength={QUESTION_LIMITS.labelLength} defaultValue={values.label} />
        </div>
        <div>
          <label htmlFor={field('type')}>Field type</label>
          <select id={field('type')} name="type" value={type} onChange={(event) => setType(event.target.value)}>
            {QUESTION_TYPES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor={field('description')}>Instructions or description (optional)</label>
        <textarea id={field('description')} name="description" rows={2} maxLength={QUESTION_LIMITS.descriptionLength} defaultValue={values.description} />
      </div>

      {CHOICE_TYPES.includes(type) && (
        <div>
          <label htmlFor={field('choices')}>Choices (one per line)</label>
          <textarea id={field('choices')} name="choices" rows={4} required defaultValue={values.choices} />
        </div>
      )}

      {type === 'number' && (
        <div className={styles.grid}>
          <div>
            <label htmlFor={field('min')}>Minimum value (optional)</label>
            <input id={field('min')} name="minValue" type="number" step="any" defaultValue={values.minValue} />
          </div>
          <div>
            <label htmlFor={field('max')}>Maximum value (optional)</label>
            <input id={field('max')} name="maxValue" type="number" step="any" defaultValue={values.maxValue} />
          </div>
        </div>
      )}

      <label className={styles.checkbox}>
        <input type="checkbox" name="isRequired" defaultChecked={values.isRequired === 'on'} />
        <span>Required (untick to make the question optional)</span>
      </label>
    </>
  );
}

function QuestionItem({ scholarshipId, question, position, isFirst, isLast }) {
  const [saveState, saveAction] = useActionState(updateQuestion, null);
  const [removeState, removeAction] = useActionState(removeQuestion, null);
  const [moveState, moveAction] = useActionState(moveQuestion, null);
  const values = saveState?.values ?? toFormValues(question);

  return (
    <li className={styles.item}>
      <div className={styles.itemHeader}>
        <span className={styles.position}>{position}</span>
        <span className={styles.type}>{QUESTION_TYPE_LABELS[question.type]}</span>
        <span className={question.is_required ? styles.required : styles.optional}>
          {question.is_required ? 'Required' : 'Optional'}
        </span>
        <form action={moveAction} className={styles.move}>
          <input type="hidden" name="scholarshipId" value={scholarshipId} />
          <input type="hidden" name="id" value={question.id} />
          {!isFirst && <SubmitButton variant="outline" name="direction" value="up" pendingText="…">↑ Move up</SubmitButton>}
          {!isLast && <SubmitButton variant="outline" name="direction" value="down" pendingText="…">↓ Move down</SubmitButton>}
        </form>
      </div>

      <FormMessage state={saveState} />
      <FormMessage state={removeState} />
      <FormMessage state={moveState} />

      {/* key: after a save the fields re-mount with the saved values */}
      <form key={question.updated_at} action={saveAction} className={styles.form}>
        <input type="hidden" name="scholarshipId" value={scholarshipId} />
        <input type="hidden" name="id" value={question.id} />
        <QuestionFields key={saveState?.stamp ?? 'initial'} idPrefix={question.id} values={values} />
        <div className={styles.itemActions}>
          <SubmitButton variant="outline" pendingText="Saving...">Save changes</SubmitButton>
        </div>
      </form>

      <form action={removeAction} className={styles.removeForm}>
        <input type="hidden" name="scholarshipId" value={scholarshipId} />
        <input type="hidden" name="id" value={question.id} />
        <ConfirmButton message={`Permanently remove the question "${question.label}"? Applications already submitted keep their answers.`}>
          Remove question
        </ConfirmButton>
      </form>
    </li>
  );
}

function AddQuestionForm({ scholarshipId }) {
  const [state, formAction] = useActionState(addQuestion, null);
  const values = state?.error ? state.values : EMPTY;

  return (
    <form action={formAction} className={`${styles.form} ${styles.addForm}`}>
      <h3 className={styles.addTitle}>Add a question</h3>
      <FormMessage state={state} />
      <input type="hidden" name="scholarshipId" value={scholarshipId} />
      {/* key: start empty again after each question is added */}
      <QuestionFields key={state?.stamp ?? 'initial'} idPrefix="new-question" values={values} />
      <div className={styles.itemActions}>
        <SubmitButton pendingText="Adding...">Add question</SubmitButton>
      </div>
    </form>
  );
}

export default function QuestionsManager({ scholarshipId, questions }) {
  return (
    <section className={styles.section}>
      <h2>Questions</h2>
      <p className={styles.description}>
        Students answer these questions, in this order, when they apply for this scholarship. Changes apply to new
        applications only; applications already submitted keep the questions and answers they were submitted with.
      </p>

      {questions.length ? (
        <ol className={styles.list}>
          {questions.map((question, index) => (
            <QuestionItem
              key={question.id}
              scholarshipId={scholarshipId}
              question={question}
              position={index + 1}
              isFirst={index === 0}
              isLast={index === questions.length - 1}
            />
          ))}
        </ol>
      ) : (
        <p className={styles.empty}>This application form has no questions yet.</p>
      )}

      <AddQuestionForm scholarshipId={scholarshipId} />
    </section>
  );
}
