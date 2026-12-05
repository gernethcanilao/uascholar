import { getScholarshipStatus, SCHOLARSHIP_STATUS_LABELS } from '@/lib/scholarship-status';
import StatusBadge from '@/components/StatusBadge/StatusBadge';

/** Current application status of a scholarship (needs status_mode, opens_on and deadline). */
export default function ScholarshipStatusBadge({ scholarship }) {
  const status = getScholarshipStatus(scholarship);
  return <StatusBadge status={status} label={SCHOLARSHIP_STATUS_LABELS[status]} />;
}
