import { notFound } from 'next/navigation';
import { requireStudent } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/validation';
import { getRequirements } from '@/lib/requirements';
import { getScholarshipStatus, describeScholarshipStatus, STATUS_COLUMNS } from '@/lib/scholarship-status';
import ScholarshipStatusBadge from '@/components/ScholarshipStatusBadge/ScholarshipStatusBadge';
import PageHeader from '@/components/PageHeader/PageHeader';
import EligibilityChecklist from '@/components/EligibilityChecklist/EligibilityChecklist';
import LinkButton from '@/components/LinkButton/LinkButton';
import StatusBadge from '@/components/StatusBadge/StatusBadge';
import styles from './page.module.css';

export const metadata = { title: 'Eligibility Checklist | UA Scholar' };

export default async function EligibilityPage({ params }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const { profile } = await requireStudent();
  const supabase = await createClient();

  const [{ data: scholarship }, { data: existing }] = await Promise.all([
    supabase
      .from('scholarships')
      .select(`id, name, slug, ${STATUS_COLUMNS}`)
      .eq('id', id)
      .eq('is_active', true)
      .maybeSingle(),
    supabase
      .from('applications')
      .select('id, status')
      .eq('scholarship_id', id)
      .eq('student_id', profile.id)
      .maybeSingle(),
  ]);

  if (!scholarship) notFound();
  const requirements = await getRequirements(supabase, scholarship.id);
  const isOpen = getScholarshipStatus(scholarship) === 'open';

  return (
    <>
      <PageHeader title="Eligibility Checklist" description={scholarship.name} />

      {existing ? (
        <div className={styles.card}>
          <p>
            You already applied for this scholarship. Current status: <StatusBadge status={existing.status} />
          </p>
          <LinkButton href={`/student/applications/${existing.id}`}>View application</LinkButton>
        </div>
      ) : !isOpen ? (
        <div className={styles.card}>
          <p>
            This scholarship is not accepting applications right now. Status: <ScholarshipStatusBadge scholarship={scholarship} />
          </p>
          <p className={styles.intro}>{describeScholarshipStatus(scholarship)}</p>
          <div className={styles.closedActions}>
            <LinkButton href={`/scholarships/${scholarship.slug}`} variant="outline">Back to scholarship details</LinkButton>
          </div>
        </div>
      ) : (
        <div className={styles.card}>
          <p className={styles.intro}>
            Review each requirement and tick the ones you meet. You can continue once all required items are checked.
          </p>
          <EligibilityChecklist
            items={requirements.eligibility}
            documents={requirements.documents}
            applyHref={`/student/scholarships/${scholarship.id}/apply`}
          />
        </div>
      )}
    </>
  );
}
