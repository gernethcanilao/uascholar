import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdmin, canAccessScholarship } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/validation';
import { getQuestions } from '@/lib/application-questions';
import PageHeader from '@/components/PageHeader/PageHeader';
import LinkButton from '@/components/LinkButton/LinkButton';
import QuestionsManager from '@/components/QuestionsManager/QuestionsManager';
import QuestionField from '@/components/QuestionField/QuestionField';
import styles from './page.module.css';

export const metadata = { title: 'Application Form | UA Scholar Admin' };

export default async function ApplicationFormBuilderPage({ params }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const { profile } = await requireAdmin();
  // Only administrators who can manage this scholarship (saving is also blocked by RLS).
  if (!(await canAccessScholarship(profile, id))) notFound();

  const supabase = await createClient();
  const { data: scholarship } = await supabase
    .from('scholarships')
    .select('id, name, slug, is_active')
    .eq('id', id)
    .maybeSingle();
  if (!scholarship) notFound();

  const questions = await getQuestions(supabase, scholarship.id);

  return (
    <>
      <PageHeader title="Application Form" description={scholarship.name}>
        <LinkButton href={`/admin/scholarships/${scholarship.id}/edit`} variant="outline">Edit scholarship</LinkButton>
        <LinkButton href={`/admin/scholarships/${scholarship.id}/requirements`} variant="outline">Manage requirements</LinkButton>
      </PageHeader>

      <p className={styles.note}>
        Supporting documents from{' '}
        <Link href={`/admin/scholarships/${scholarship.id}/requirements`}>Manage requirements</Link> are added to the
        end of this form automatically. Use a <strong>File upload</strong> question only for an upload that belongs
        with a specific question.
      </p>

      <div className={styles.columns}>
        <QuestionsManager scholarshipId={scholarship.id} questions={questions} />

        <section className={styles.preview} aria-labelledby="preview-title">
          <h2 id="preview-title">Preview</h2>
          <p className={styles.previewNote}>What students see (saved questions only).</p>
          {questions.length ? (
            <fieldset disabled className={styles.previewFields}>
              {questions.map((question) => <QuestionField key={question.id} question={question} />)}
            </fieldset>
          ) : (
            <p className={styles.previewNote}>No questions yet.</p>
          )}
        </section>
      </div>
    </>
  );
}
