import { formatDate, formatPeso } from '@/lib/format';
import styles from './ApplicationAnswers.module.css';

/**
 * Shows a submitted application's answers exactly as they were submitted.
 *   Version 2: { version: 2, answers: [{ questionId, label, type, value }] } - the questions are stored
 *              with the answers, so later changes to the scholarship's form do not affect this view.
 *   Version 1: the original fixed questions { reason, monthlyFamilyIncome, numberOfSiblings, achievements }.
 */
const LEGACY_QUESTIONS = [
  { key: 'reason', label: 'Why are you applying for this scholarship?' },
  { key: 'monthlyFamilyIncome', label: 'Monthly family income', format: formatPeso },
  { key: 'numberOfSiblings', label: 'Number of siblings' },
  { key: 'achievements', label: 'Achievements, awards or memberships' },
];

function AnswerValue({ answer }) {
  const { type, value } = answer;
  if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) {
    return <span className={styles.none}>No answer</span>;
  }
  if (type === 'checkboxes' && Array.isArray(value)) {
    return <ul className={styles.list}>{value.map((item) => <li key={item}>{item}</li>)}</ul>;
  }
  if (type === 'file' && value.documentId) {
    return <a href={`/api/documents/${value.documentId}`}>{value.fileName || 'Download file'}</a>;
  }
  if (type === 'date') return formatDate(value);
  if (type === 'number') return Number(value).toLocaleString('en-PH');
  return <span className={styles.text}>{String(value)}</span>;
}

export default function ApplicationAnswers({ data }) {
  const answers = data?.version === 2 && Array.isArray(data.answers)
    ? data.answers
    : LEGACY_QUESTIONS.map((question) => ({
      questionId: question.key,
      label: question.label,
      type: 'legacy',
      value: data?.[question.key] == null || data[question.key] === ''
        ? null
        : (question.format ? question.format(data[question.key]) : data[question.key]),
    }));

  if (!answers.length) return <p className={styles.none}>This application form had no questions.</p>;

  return (
    <dl className={styles.answers}>
      {answers.map((answer) => (
        <div key={answer.questionId} className={styles.row}>
          <dt>{answer.label}</dt>
          <dd><AnswerValue answer={answer} /></dd>
        </div>
      ))}
    </dl>
  );
}
