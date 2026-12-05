'use client';

import { useState } from 'react';
import Link from 'next/link';
import styles from './EligibilityChecklist.module.css';

/**
 * Interactive checklist: the "Proceed" button unlocks when every REQUIRED requirement is ticked.
 * items / documents: [{ id, title, details, is_required }] from scholarship_requirements.
 */
export default function EligibilityChecklist({ items = [], documents = [], applyHref }) {
  const [checked, setChecked] = useState(() => new Set());
  const required = items.filter((item) => item.is_required);
  const requiredMet = required.filter((item) => checked.has(item.id)).length;
  const allChecked = requiredMet === required.length;

  function toggle(id) {
    setChecked((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className={styles.wrapper}>
      <ul className={styles.list}>
        {items.map((item) => (
          <li key={item.id}>
            <label className={`${styles.item} ${checked.has(item.id) ? styles.done : ''}`}>
              <input type="checkbox" checked={checked.has(item.id)} onChange={() => toggle(item.id)} />
              <span>
                {item.title}
                {!item.is_required && <span className={styles.optional}> (optional)</span>}
                {item.details && <span className={styles.details}>{item.details}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>

      {documents.length > 0 && (
        <div className={styles.documents}>
          <strong>Prepare these documents (PDF, PNG or JPG, max 5 MB each):</strong>
          <ul>
            {documents.map((doc) => (
              <li key={doc.id}>
                {doc.title}
                {!doc.is_required && <span className={styles.optional}> (optional)</span>}
                {doc.details && <span className={styles.details}>{doc.details}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={styles.footer}>
        <span className={styles.progress}>
          {requiredMet} of {required.length} required requirements met
        </span>
        {allChecked ? (
          <Link href={applyHref} className={styles.proceed}>Proceed to application →</Link>
        ) : (
          <span className={styles.locked} aria-disabled="true">Proceed to application</span>
        )}
      </div>
    </div>
  );
}
