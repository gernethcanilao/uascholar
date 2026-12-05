import { notFound } from 'next/navigation';
import { requireAdmin, canAccessScholarship } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/validation';
import { getRequirements } from '@/lib/requirements';
import PageHeader from '@/components/PageHeader/PageHeader';
import LinkButton from '@/components/LinkButton/LinkButton';
import FormMessage from '@/components/FormMessage/FormMessage';
import RequirementsManager from '@/components/RequirementsManager/RequirementsManager';
import styles from './page.module.css';

export const metadata = { title: 'Manage Requirements | UA Scholar Admin' };

export default async function ManageRequirementsPage({ params, searchParams }) {
  const { id } = await params;
  const { created } = await searchParams;
  if (!isUuid(id)) notFound();

  const { profile } = await requireAdmin();
  // Scholarship Admins can only manage their assigned scholarships (saving is also blocked by RLS).
  if (!(await canAccessScholarship(profile, id))) notFound();

  const supabase = await createClient();
  const { data: scholarship } = await supabase
    .from('scholarships')
    .select('id, name, slug, is_active')
    .eq('id', id)
    .maybeSingle();
  if (!scholarship) notFound();

  const requirements = await getRequirements(supabase, scholarship.id);

  return (
    <>
      <PageHeader title="Manage Requirements" description={scholarship.name}>
        <LinkButton href={`/admin/scholarships/${scholarship.id}/edit`} variant="outline">Edit scholarship</LinkButton>
        <LinkButton href={`/admin/scholarships/${scholarship.id}/form`} variant="outline">Application form</LinkButton>
        {scholarship.is_active && <LinkButton href={`/scholarships/${scholarship.slug}`} variant="outline">View page</LinkButton>}
      </PageHeader>

      {created === '1' && (
        <FormMessage state={{ success: 'Scholarship created. Now add its eligibility requirements and supporting documents, then set up its application form.' }} />
      )}

      <div className={styles.sections}>
        <RequirementsManager
          scholarshipId={scholarship.id}
          kind="eligibility"
          items={requirements.eligibility}
          title="Eligibility requirements"
          description="Students tick these on the eligibility checklist before applying. Required items must all be ticked; optional ones are shown for information."
          titleLabel="Requirement"
          addLabel="Add requirement"
          emptyText="No eligibility requirements yet."
        />
        <RequirementsManager
          scholarshipId={scholarship.id}
          kind="document"
          items={requirements.documents}
          title="Supporting documents"
          description="Each document becomes an upload field on the application form. Students must upload every required document; optional ones may be skipped."
          titleLabel="Document name"
          addLabel="Add document"
          emptyText="No supporting documents yet."
        />
      </div>
    </>
  );
}
