import Link from 'next/link';
import { requireAdmin } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { ROLES } from '@/lib/constants';
import { formatDate } from '@/lib/format';
import { STATUS_COLUMNS } from '@/lib/scholarship-status';
import { deleteScholarship } from './actions';
import PageHeader from '@/components/PageHeader/PageHeader';
import StatusBadge from '@/components/StatusBadge/StatusBadge';
import ScholarshipStatusBadge from '@/components/ScholarshipStatusBadge/ScholarshipStatusBadge';
import LinkButton from '@/components/LinkButton/LinkButton';
import ConfirmDialogButton from '@/components/ConfirmDialogButton/ConfirmDialogButton';
import EmptyState from '@/components/EmptyState/EmptyState';
import styles from './page.module.css';

export const metadata = { title: 'Scholarship Management | UA Scholar Admin' };

export default async function ScholarshipManagementPage() {
  const { profile } = await requireAdmin();
  const isSuperAdmin = profile.role === ROLES.SUPER_ADMIN;
  const supabase = await createClient();

  const [{ data: scholarships }, { data: assignments }] = await Promise.all([
    supabase.from('scholarships').select(`id, name, category, is_active, ${STATUS_COLUMNS}`).order('name'),
    supabase.from('admin_assignments').select('scholarship_id').eq('admin_id', profile.id),
  ]);

  const assignedIds = new Set((assignments ?? []).map((item) => item.scholarship_id));
  const canEdit = (id) => isSuperAdmin || assignedIds.has(id);

  return (
    <>
      <PageHeader title="Scholarship Management" description="Edit scholarship information, requirements, status and deadlines.">
        {isSuperAdmin && <LinkButton href="/admin/scholarships/new">+ Add scholarship</LinkButton>}
      </PageHeader>

      {scholarships?.length ? (
        <div className={styles.tableWrapper}>
          <table>
            <thead>
              <tr><th>Name</th><th>Category</th><th>Application status</th><th>Opens</th><th>Deadline</th><th>Listing</th><th>Actions</th></tr>
            </thead>
            <tbody>
              {scholarships.map((scholarship) => (
                <tr key={scholarship.id}>
                  <td className={styles.name}>{scholarship.name}</td>
                  <td>{scholarship.category}</td>
                  <td><ScholarshipStatusBadge scholarship={scholarship} /></td>
                  <td>{formatDate(scholarship.opens_on)}</td>
                  <td>{formatDate(scholarship.deadline)}</td>
                  <td><StatusBadge status={scholarship.is_active ? 'active' : 'inactive'} label={scholarship.is_active ? 'Listed' : 'Hidden'} /></td>
                  <td>
                    <div className={styles.actions}>
                      {canEdit(scholarship.id) && (
                        <>
                          <Link href={`/admin/scholarships/${scholarship.id}/edit`}>Edit scholarship</Link>
                          <Link href={`/admin/scholarships/${scholarship.id}/requirements`}>Manage requirements</Link>
                          <Link href={`/admin/scholarships/${scholarship.id}/form`}>Application form</Link>
                        </>
                      )}
                      {isSuperAdmin && (
                        <form action={deleteScholarship}>
                          <input type="hidden" name="id" value={scholarship.id} />
                          <ConfirmDialogButton
                            title="Are you sure you want to remove this scholarship?"
                            description={`"${scholarship.name}" will be removed. If it already has applications, it is hidden from students instead so their records are kept.`}
                          >
                            Remove
                          </ConfirmDialogButton>
                        </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title="No scholarships yet" />
      )}
    </>
  );
}
