import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentUser, canAccessScholarship } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { ROLES } from '@/lib/constants';
import { getRequirements } from '@/lib/requirements';
import { getScholarshipStatus, describeScholarshipStatus } from '@/lib/scholarship-status';
import LinkButton from '@/components/LinkButton/LinkButton';
import ScholarshipStatusBadge from '@/components/ScholarshipStatusBadge/ScholarshipStatusBadge';
import styles from './page.module.css';

function DetailList({ title, items, ordered = false }) {
  if (!items?.length) return null;
  const List = ordered ? 'ol' : 'ul';
  return (
    <section className={styles.block}>
      <h2>{title}</h2>
      <List className={ordered ? styles.steps : styles.list}>
        {items.map((item, index) => <li key={index}>{item}</li>)}
      </List>
    </section>
  );
}

/** Eligibility requirements / supporting documents with their instructions and required/optional tag. */
function RequirementList({ title, items }) {
  if (!items?.length) return null;
  return (
    <section className={styles.block}>
      <h2>{title}</h2>
      <ul className={styles.list}>
        {items.map((item) => (
          <li key={item.id}>
            <span className={styles.requirementTitle}>{item.title}</span>
            {!item.is_required && <span className={styles.optional}>Optional</span>}
            {item.details && <span className={styles.requirementDetails}>{item.details}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function ScholarshipDetailsPage({ params }) {
  const { slug } = await params;

  // Logged-in users only (also enforced by the middleware and by database policies).
  const current = await getCurrentUser();
  if (!current) redirect(`/login?next=${encodeURIComponent(`/scholarships/${slug}`)}`);

  const supabase = await createClient();

  const { data: scholarship } = await supabase
    .from('scholarships')
    .select('*')
    .eq('slug', slug)
    .eq('is_active', true)
    .maybeSingle();

  if (!scholarship) notFound();

  const [requirements, canManage] = await Promise.all([
    getRequirements(supabase, scholarship.id),
    canAccessScholarship(current.profile, scholarship.id),
  ]);
  const requiredDocumentCount = requirements.documents.filter((item) => item.is_required).length;
  const optionalDocumentCount = requirements.documents.length - requiredDocumentCount;
  const isOpen = getScholarshipStatus(scholarship) === 'open';

  const eligibilityPath = `/student/scholarships/${scholarship.id}/eligibility`;

  let callToAction = null;
  if (current.profile.role === ROLES.STUDENT && isOpen) {
    callToAction = <LinkButton href={eligibilityPath} size="lg">Check eligibility &amp; apply</LinkButton>;
  }

  return (
    <>
      <header className={styles.hero}>
        <div className="container">
          <Link href="/scholarships" className={styles.back}>← All scholarships</Link>
          <span className={styles.category}>{scholarship.category}</span>
          <h1 className={styles.title}>{scholarship.name}</h1>
          <p className={styles.summary}>{scholarship.summary}</p>
        </div>
      </header>

      <div className={`container ${styles.layout}`}>
        <div className={styles.main}>
          <DetailList title="Benefits" items={scholarship.benefits} />
          <RequirementList title="Eligibility requirements" items={requirements.eligibility} />
          <DetailList title="Application process" items={scholarship.application_process} ordered />
          <RequirementList title="Supporting documents" items={requirements.documents} />
        </div>

        <aside className={styles.aside}>
          <div className={styles.applyCard}>
            <h2>Apply for this program</h2>
            <dl className={styles.facts}>
              <div>
                <dt>Status</dt>
                <dd><ScholarshipStatusBadge scholarship={scholarship} /></dd>
              </div>
              <div>
                <dt>Category</dt>
                <dd>{scholarship.category}</dd>
              </div>
              {scholarship.opens_on && (
                <div>
                  <dt>Opens</dt>
                  <dd>{formatDate(scholarship.opens_on)}</dd>
                </div>
              )}
              <div>
                <dt>Deadline</dt>
                <dd>{scholarship.deadline ? formatDate(scholarship.deadline) : 'No fixed deadline'}</dd>
              </div>
              {requirements.documents.length > 0 && (
                <div>
                  <dt>Documents</dt>
                  <dd>
                    {requiredDocumentCount} required
                    {optionalDocumentCount > 0 && `, ${optionalDocumentCount} optional`}
                  </dd>
                </div>
              )}
            </dl>
            <p className={styles.statusNote}>{describeScholarshipStatus(scholarship)}</p>
            {callToAction && <div className={styles.applyAction}>{callToAction}</div>}
          </div>

          {canManage && (
            <div className={styles.manageCard}>
              <h2>Manage this scholarship</h2>
              <div className={styles.manageActions}>
                <LinkButton href={`/admin/scholarships/${scholarship.id}/edit`} variant="outline">Edit scholarship</LinkButton>
                <LinkButton href={`/admin/scholarships/${scholarship.id}/requirements`} variant="outline">Manage requirements</LinkButton>
                <LinkButton href={`/admin/scholarships/${scholarship.id}/form`} variant="outline">Application form</LinkButton>
              </div>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
