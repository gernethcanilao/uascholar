import { QUESTION_LIMITS, questionFieldName } from '@/lib/question-types';
import styles from './QuestionField.module.css';

const ACCEPTED_FILES = 'application/pdf,image/png,image/jpeg';

/**
 * One application question as a form field. Used by the student application form and by the
 * administrator's preview. `value` re-fills the field after a failed submit (string, or array for checkboxes).
 */
export default function QuestionField({ question, value }) {
  const name = questionFieldName(question.id);
  const id = `field-${question.id}`;
  const descriptionId = question.description ? `${id}-description` : undefined;
  const required = question.is_required;

  const heading = (
    <>
      {question.label}
      {!required && <span className={styles.optional}> (optional)</span>}
    </>
  );
  const description = question.description && (
    <p id={descriptionId} className={styles.description}>{question.description}</p>
  );

  // Groups of radio buttons / checkboxes are labelled by a fieldset legend.
  if (question.type === 'multiple_choice' || question.type === 'checkboxes') {
    const isCheckbox = question.type === 'checkboxes';
    const picked = Array.isArray(value) ? value : [value];
    return (
      <fieldset className={styles.group} aria-describedby={descriptionId}>
        <legend className={styles.legend}>{heading}</legend>
        {description}
        {isCheckbox && required && <p className={styles.description}>Select at least one.</p>}
        <div className={styles.choices}>
          {question.choices.map((choice) => (
            <label key={choice} className={styles.choice}>
              <input
                type={isCheckbox ? 'checkbox' : 'radio'}
                name={name}
                value={choice}
                required={!isCheckbox && required}
                defaultChecked={picked.includes(choice)}
              />
              <span>{choice}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  let input;
  switch (question.type) {
    case 'long_text':
      input = <textarea id={id} name={name} rows={4} required={required} maxLength={QUESTION_LIMITS.longAnswerLength} defaultValue={value} aria-describedby={descriptionId} />;
      break;
    case 'number':
      input = (
        <input
          id={id} name={name} type="number" step="any" required={required} defaultValue={value} aria-describedby={descriptionId}
          min={question.min_value ?? undefined} max={question.max_value ?? undefined}
        />
      );
      break;
    case 'date':
      input = <input id={id} name={name} type="date" required={required} defaultValue={value} aria-describedby={descriptionId} />;
      break;
    case 'dropdown':
      input = (
        <select id={id} name={name} required={required} defaultValue={value ?? ''} aria-describedby={descriptionId}>
          <option value="">Select an answer</option>
          {question.choices.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
        </select>
      );
      break;
    case 'file':
      input = <input id={id} name={name} type="file" accept={ACCEPTED_FILES} required={required} aria-describedby={descriptionId} />;
      break;
    default:
      input = <input id={id} name={name} required={required} maxLength={QUESTION_LIMITS.shortAnswerLength} defaultValue={value} aria-describedby={descriptionId} />;
  }

  return (
    <div className={question.type === 'file' ? styles.fileRow : styles.field}>
      <label htmlFor={id}>{heading}</label>
      {description}
      {input}
      {question.type === 'file' && <p className={styles.description}>PDF, PNG or JPG, up to 5 MB.</p>}
    </div>
  );
}
