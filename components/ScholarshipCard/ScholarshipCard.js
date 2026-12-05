import Link from 'next/link';
import { formatDate } from '@/lib/format';
import ScholarshipStatusBadge from '@/components/ScholarshipStatusBadge/ScholarshipStatusBadge';
import styles from './ScholarshipCard.module.css';

export default function ScholarshipCard({ scholarship }) {
  const tone = styles[scholarship.category?.toLowerCase()] ?? '';

  return (
    <article className={`${styles.card} ${tone}`}>
      <div className={styles.top}>
        <span className={styles.category}>{scholarship.category}</span>
        <ScholarshipStatusBadge scholarship={scholarship} />
      </div>
      <h3 className={styles.title}>
        <Link href={`/scholarships/${scholarship.slug}`} className={styles.titleLink}>
          {scholarship.name}
        </Link>
      </h3>
      <p className={styles.summary}>{scholarship.summary}</p>
      {(scholarship.opens_on || scholarship.deadline) && (
        <p className={styles.dates}>
          {scholarship.opens_on && <span>Opens {formatDate(scholarship.opens_on)}</span>}
          {scholarship.deadline && <span>Deadline {formatDate(scholarship.deadline)}</span>}
        </p>
      )}
      <span className={styles.link} aria-hidden="true">
        View details <span className={styles.arrow}>→</span>
      </span>
    </article>
  );
}
