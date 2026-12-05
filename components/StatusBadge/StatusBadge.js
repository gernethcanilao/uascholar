import { capitalize } from '@/lib/format';
import styles from './StatusBadge.module.css';

/**
 * Coloured label for pending / approved / rejected, active / inactive, or a scholarship status
 * (open / upcoming / closed / unavailable). `label` overrides the text shown.
 */
export default function StatusBadge({ status, label }) {
  return <span className={`${styles.badge} ${styles[status] ?? ''}`}>{label ?? capitalize(status)}</span>;
}
