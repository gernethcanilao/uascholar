import Link from 'next/link';
import { requireSuperAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/validation';
import { formatDate, formatDateTime } from '@/lib/format';
import { STATUS_MODE_OPTIONS } from '@/lib/scholarship-status';
import { QUESTION_TYPE_LABELS } from '@/lib/question-types';
import PageHeader from '@/components/PageHeader/PageHeader';
import EmptyState from '@/components/EmptyState/EmptyState';
import styles from './page.module.css';

export const metadata = { title: 'Scholarship Activity Log | UA Scholar Admin' };

// View-only. Records are written by database triggers; RLS lets only the General Admin read them and
// nobody (including the General Admin) can change or delete them. This page has no forms on purpose.

const PAGE_SIZE = 50;

const FIELD_LABELS = {
  scholarship: 'Scholarship',
  name: 'Name',
  category: 'Category',
  summary: 'Description',
  benefits: 'Benefits',
  application_process: 'Application process',
  opens_on: 'Opening date',
  deadline: 'Deadline',
  status_mode: 'Status',
  is_active: 'Listing',
  eligibility: 'Eligibility requirement',
  document: 'Supporting document',
  question: 'Application question',
};

/** Filter by the kind of information involved. */
const AREAS = {
  information: { label: 'Scholarship information', fields: ['name', 'category', 'summary'] },
  benefits: { label: 'Benefits', fields: ['benefits'] },
  process: { label: 'Application process', fields: ['application_process'] },
  eligibility: { label: 'Eligibility requirements', fields: ['eligibility'] },
  documents: { label: 'Supporting documents', fields: ['document'] },
  questions: { label: 'Application form questions', fields: ['question'] },
  status: { label: 'Status and listing', fields: ['status_mode', 'is_active'] },
  dates: { label: 'Opening dates and deadlines', fields: ['opens_on', 'deadline'] },
  lifecycle: { label: 'Created or deleted scholarships', fields: ['scholarship'] },
};

const STATUS_MODE_LABELS = Object.fromEntries(STATUS_MODE_OPTIONS.map((option) => [option.value, option.label]));

function actionLabel(entry) {
  const field = FIELD_LABELS[entry.field] ?? entry.field;
  switch (entry.action) {
    case 'created': return 'Created scholarship';
    case 'deleted': return 'Deleted scholarship';
    case 'updated': return `Edited ${field.toLowerCase()}`;
    case 'requirement_added': return `Added ${field.toLowerCase()}`;
    case 'requirement_updated': return `Edited ${field.toLowerCase()}`;
    case 'requirement_removed': return `Removed ${field.toLowerCase()}`;
    case 'question_added': return 'Added application question';
    case 'question_updated': return 'Edited application question';
    case 'question_removed': return 'Removed application question';
    default: return entry.action;
  }
}

function actionTone(action) {
  if (action === 'created' || action.endsWith('_added')) return styles.added;
  if (action === 'deleted' || action.endsWith('_removed')) return styles.removed;
  return styles.edited;
}

function scalarText(field, value) {
  if (value === null || value === undefined || value === '') return '—';
  if (field === 'opens_on' || field === 'deadline') return formatDate(value);
  if (field === 'status_mode') return STATUS_MODE_LABELS[value] ?? value;
  if (field === 'is_active') return value ? 'Listed (visible to students)' : 'Hidden';
  return String(value);
}

/** Renders one stored value. `other` is the value on the opposite side, used to highlight list changes. */
function Value({ field, value, other }) {
  if (value === null || value === undefined) return <span className={styles.none}>—</span>;

  if (Array.isArray(value)) {
    if (!value.length) return <span className={styles.none}>(empty)</span>;
    const otherItems = new Set(Array.isArray(other) ? other : []);
    return (
      <ul className={styles.valueList}>
        {value.map((item, index) => (
          <li key={index} className={other !== undefined && !otherItems.has(item) ? styles.changed : undefined}>{item}</li>
        ))}
      </ul>
    );
  }

  // Application question: { label, type, description, choices, is_required, min_value, max_value }
  if (typeof value === 'object' && 'label' in value && 'type' in value) {
    const range = [value.min_value != null && `min ${value.min_value}`, value.max_value != null && `max ${value.max_value}`].filter(Boolean);
    return (
      <div className={styles.requirement}>
        <strong>{value.label}</strong>
        <span className={styles.details}>{QUESTION_TYPE_LABELS[value.type] ?? value.type}{range.length ? ` (${range.join(', ')})` : ''}</span>
        {value.description && <span className={styles.details}>{value.description}</span>}
        {value.choices?.length > 0 && <span className={styles.details}>Choices: {value.choices.join(' · ')}</span>}
        <span className={styles.tag}>{value.is_required ? 'Required' : 'Optional'}</span>
      </div>
    );
  }

  // Requirement: { title, details, is_required }
  if (typeof value === 'object' && 'title' in value) {
    return (
      <div className={styles.requirement}>
        <strong>{value.title}</strong>
        {value.details && <span className={styles.details}>{value.details}</span>}
        <span className={styles.tag}>{value.is_required ? 'Required' : 'Optional'}</span>
      </div>
    );
  }

  // Whole scholarship (created / deleted)
  if (typeof value === 'object') {
    return (
      <dl className={styles.snapshot}>
        {Object.keys(FIELD_LABELS).filter((key) => key in value).map((key) => (
          <div key={key}>
            <dt>{FIELD_LABELS[key]}</dt>
            <dd>{Array.isArray(value[key]) ? value[key].join('; ') || '—' : scalarText(key, value[key])}</dd>
          </div>
        ))}
      </dl>
    );
  }

  return <span className={styles.text}>{scalarText(field, value)}</span>;
}

function pageHref(params, page) {
  const query = new URLSearchParams();
  if (params.scholarship) query.set('scholarship', params.scholarship);
  if (params.area) query.set('area', params.area);
  if (page > 1) query.set('page', String(page));
  const text = query.toString();
  return `/admin/activity-log${text ? `?${text}` : ''}`;
}

export default async function ScholarshipActivityLogPage({ searchParams }) {
  await requireSuperAdmin();
  const raw = await searchParams;

  const params = {
    scholarship: isUuid(raw.scholarship) ? raw.scholarship : '',
    area: Object.hasOwn(AREAS, raw.area ?? '') ? raw.area : '',
  };
  const page = Math.min(Math.max(Number.parseInt(raw.page, 10) || 1, 1), 10000);

  const supabase = await createClient();
  let query = supabase
    .from('scholarship_activity_log')
    .select('id, scholarship_id, scholarship_name, actor_name, actor_email, action, field, old_value, new_value, created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (params.scholarship) query = query.eq('scholarship_id', params.scholarship);
  if (params.area) query = query.in('field', AREAS[params.area].fields);

  const [{ data: entries, count, error }, { data: scholarships }] = await Promise.all([
    query,
    supabase.from('scholarships').select('id, name').order('name'),
  ]);
  if (error) throw error;

  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const filtered = Boolean(params.scholarship || params.area);

  return (
    <>
      <PageHeader
        title="Scholarship Activity Log"
        description="Changes made by administrators to scholarship information, requirements, application forms, statuses and deadlines. Records are created automatically and cannot be edited or deleted."
      />

      <form method="get" className={styles.filters}>
        <div>
          <label htmlFor="scholarship">Scholarship</label>
          <select id="scholarship" name="scholarship" defaultValue={params.scholarship}>
            <option value="">All scholarships</option>
            {(scholarships ?? []).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="area">Information involved</label>
          <select id="area" name="area" defaultValue={params.area}>
            <option value="">All changes</option>
            {Object.entries(AREAS).map(([value, area]) => <option key={value} value={value}>{area.label}</option>)}
          </select>
        </div>
        <div className={styles.filterActions}>
          <button type="submit" className={styles.filterButton}>Show</button>
          {filtered && <Link href="/admin/activity-log">Clear filters</Link>}
        </div>
      </form>

      {entries?.length ? (
        <>
          <p className={styles.count}>
            {count} {count === 1 ? 'record' : 'records'}
            {totalPages > 1 && ` · page ${page} of ${totalPages}`}
          </p>
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Date and time</th>
                  <th>Administrator</th>
                  <th>Scholarship</th>
                  <th>Action</th>
                  <th>Previous value</th>
                  <th>Updated value</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td className={styles.when}>{formatDateTime(entry.created_at)}</td>
                    <td>
                      <span className={styles.actor}>{entry.actor_name}</span>
                      {entry.actor_email && entry.actor_email !== entry.actor_name && (
                        <span className={styles.email}>{entry.actor_email}</span>
                      )}
                    </td>
                    <td>
                      {entry.scholarship_id ? (
                        <Link href={pageHref({ ...params, scholarship: entry.scholarship_id }, 1)}>{entry.scholarship_name}</Link>
                      ) : entry.scholarship_name}
                    </td>
                    <td><span className={`${styles.action} ${actionTone(entry.action)}`}>{actionLabel(entry)}</span></td>
                    <td className={styles.value}>
                      <Value field={entry.field} value={entry.old_value} other={entry.new_value ?? undefined} />
                    </td>
                    <td className={styles.value}>
                      <Value field={entry.field} value={entry.new_value} other={entry.old_value ?? undefined} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <nav className={styles.pagination} aria-label="Pages">
              {page > 1 ? <Link href={pageHref(params, page - 1)}>← Newer</Link> : <span />}
              {page < totalPages ? <Link href={pageHref(params, page + 1)}>Older →</Link> : <span />}
            </nav>
          )}
        </>
      ) : (
        <EmptyState
          title="No activity recorded"
          message={filtered ? 'No records match these filters.' : 'Changes to scholarships will appear here automatically.'}
        />
      )}
    </>
  );
}
