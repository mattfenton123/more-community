/**
 * Looks up a community's active primary sponsor (club-specific first, falling back to regional/global)
 * so club roundup and ticket confirmation emails can include a subtle "Supported by [Business]" footer.
 */
export async function getCommunityPrimarySponsor(supabaseAdmin, communityId) {
  if (!supabaseAdmin || !communityId) return null;
  try {
    const { data: assigns } = await supabaseAdmin
      .from('sponsorship_assignments')
      .select('sponsor_id, target_id, target_type')
      .or(`and(target_type.eq.community,target_id.eq.${communityId}),target_type.eq.region,target_type.eq.global`)
      .limit(10);

    if (!Array.isArray(assigns) || assigns.length === 0) return null;

    // Prefer direct club sponsor over regional/global sponsor
    const ordered = [...assigns].sort((a, b) => {
      const rank = (t) => (t === 'community' ? 0 : t === 'region' ? 1 : 2);
      return rank(a.target_type) - rank(b.target_type);
    });

    const sponsorIds = Array.from(new Set(ordered.map((a) => a.sponsor_id).filter(Boolean)));
    if (sponsorIds.length === 0) return null;

    const { data: sponsors } = await supabaseAdmin
      .from('sponsors')
      .select('id, name, perk, url, cta_url, status')
      .in('id', sponsorIds);

    const activeById = new Map(
      (sponsors || []).filter((s) => s && s.status !== 'cancelled').map((s) => [s.id, s])
    );

    for (const a of ordered) {
      const sp = activeById.get(a.sponsor_id);
      if (sp) return sp;
    }
    return null;
  } catch (err) {
    console.warn('getCommunityPrimarySponsor skipped:', err?.message || err);
    return null;
  }
}
