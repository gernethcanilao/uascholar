import { APP_TIME_ZONE, formatDate } from './format';

/**
 * Scholarship application status. The same rule runs in the database
 * (public.scholarship_status, used by RLS to accept or refuse applications), so
 * what students see always matches what the database allows.
 *
 *   status_mode = 'auto'  -> Upcoming before opens_on, Closed after deadline, otherwise Open
 *   anything else         -> exactly what the administrator chose; never changed automatically
 *                            (so "Temporarily Unavailable" is never overridden by the dates)
 */
export const SCHOLARSHIP_STATUS_LABELS = {
  open: 'Open for Applications',
  upcoming: 'Upcoming',
  closed: 'Closed',
  unavailable: 'Temporarily Unavailable',
};

export const STATUS_MODE_OPTIONS = [
  { value: 'auto', label: 'Automatic (based on the opening date and deadline)' },
  { value: 'open', label: 'Open for Applications' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'closed', label: 'Closed' },
  { value: 'unavailable', label: 'Temporarily Unavailable' },
];

export const STATUS_MODES = STATUS_MODE_OPTIONS.map((option) => option.value);

const isoDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
});

/** Today's date in the Philippines as YYYY-MM-DD. */
export function todayInManila() {
  return isoDateFormatter.format(new Date());
}

/** Returns 'open' | 'upcoming' | 'closed' | 'unavailable'. */
export function getScholarshipStatus({ status_mode: mode = 'auto', opens_on: opensOn, deadline }) {
  if (mode && mode !== 'auto') return mode;
  const today = todayInManila();
  if (opensOn && today < opensOn) return 'upcoming';
  if (deadline && today > deadline) return 'closed';
  return 'open';
}

/** One sentence for students explaining the current status. */
export function describeScholarshipStatus(scholarship) {
  const status = getScholarshipStatus(scholarship);
  switch (status) {
    case 'upcoming':
      return scholarship.opens_on
        ? `Applications open on ${formatDate(scholarship.opens_on)}.`
        : 'Applications have not opened yet.';
    case 'closed':
      return scholarship.deadline && scholarship.status_mode === 'auto'
        ? `Applications closed on ${formatDate(scholarship.deadline)}.`
        : 'The application period has ended.';
    case 'unavailable':
      return 'Applications are temporarily unavailable. Please check back later.';
    default:
      return scholarship.deadline
        ? `Applications are accepted until ${formatDate(scholarship.deadline)}.`
        : 'Applications are being accepted.';
  }
}

/** Columns needed to compute and describe the status. */
export const STATUS_COLUMNS = 'status_mode, opens_on, deadline';
