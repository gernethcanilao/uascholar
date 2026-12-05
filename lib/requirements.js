import 'server-only';

/**
 * Requirements of one scholarship, split by kind and in display order.
 * RLS decides visibility (same as the scholarship itself).
 * Returns { eligibility: [...], documents: [...] } with { id, title, details, is_required } items.
 */
export async function getRequirements(supabase, scholarshipId) {
  const { data, error } = await supabase
    .from('scholarship_requirements')
    .select('id, kind, title, details, is_required, sort_order, updated_at')
    .eq('scholarship_id', scholarshipId)
    .order('sort_order')
    .order('created_at');
  if (error) throw error;

  const rows = data ?? [];
  return {
    eligibility: rows.filter((row) => row.kind === 'eligibility'),
    documents: rows.filter((row) => row.kind === 'document'),
  };
}
