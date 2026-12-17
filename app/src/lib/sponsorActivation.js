/**
 * Shared idempotent helper that activates an approved Business Sponsor proposal
 * into live `public.sponsors` + `public.sponsorship_assignments` rows once Stripe
 * confirms payment (called by both /api/stripe/webhook and /api/partner-proposals/activate).
 */

export async function activateSponsorProposal({
  supabaseAdmin,
  proposalId,
  stripeSessionId = null,
  stripeSubscriptionId = null,
}) {
  if (!supabaseAdmin || !proposalId) {
    throw new Error('Missing supabaseAdmin or proposalId');
  }

  const { data: proposal, error: propErr } = await supabaseAdmin
    .from('partner_proposals')
    .select('*')
    .eq('id', proposalId)
    .maybeSingle();

  if (propErr || !proposal) {
    throw new Error(propErr?.message || 'Proposal not found');
  }

  if (proposal.type !== 'business_sponsor') {
    return { skipped: true, reason: 'not_a_sponsor_proposal', proposal };
  }

  // Idempotent guard: already activated with a live sponsor row
  if (proposal.status === 'active' && proposal.sponsor_id) {
    return { alreadyActive: true, sponsorId: proposal.sponsor_id, proposal };
  }

  // Fetch community name & location for rich sponsor profile defaults
  const { data: primaryComm } =
    proposal.community_id && proposal.community_id !== 'regional'
      ? await supabaseAdmin
          .from('communities')
          .select('id, name, leader_id, location_name')
          .eq('id', proposal.community_id)
          .maybeSingle()
      : { data: null };

  const fallbackLogo = `https://ui-avatars.com/api/?name=${encodeURIComponent(
    proposal.title || 'Sponsor'
  )}&background=EB5738&color=fff&size=256`;

  const sponsorPayload = {
    name: proposal.title,
    logo: proposal.banner_url || fallbackLogo,
    url: proposal.cta_url || proposal.website || 'https://www.morecommunity.app/partner',
    tier:
      proposal.tier === 'town_supporter' ||
      proposal.tier === 'club_headline' ||
      proposal.tier === 'network_sponsor'
        ? 'Headline'
        : 'Community',
    contact_email: proposal.contact_email || null,
    tagline: proposal.tagline || null,
    bio:
      proposal.description ||
      `${proposal.title} proudly backs grassroots local communities on More Community.`,
    perk: proposal.perk || null,
    category: proposal.category || 'Local Business',
    location: primaryComm?.location_name || 'Local Area',
    hero_image: proposal.banner_url || null,
    community_support_statement: proposal.perk
      ? `${proposal.title} supports local club members with: ${proposal.perk}`
      : `${proposal.title} helps keep local grassroots clubs welcoming and accessible on More Community.`,
    cta_text: proposal.cta_text || 'Visit Website',
    cta_url: proposal.cta_url || proposal.website || null,
    status: 'active',
    owner_user_id: proposal.proposer_user_id,
    proposal_id: proposal.id,
    stripe_subscription_id: stripeSubscriptionId || proposal.stripe_subscription_id || null,
  };

  // Check if a sponsor row already exists for this proposal (race-safe idempotency)
  let sponsorRow = null;
  const { data: existingSponsor } = await supabaseAdmin
    .from('sponsors')
    .select('*')
    .eq('proposal_id', proposal.id)
    .maybeSingle();

  if (existingSponsor) {
    const { data: updatedSp, error: updSpErr } = await supabaseAdmin
      .from('sponsors')
      .update(sponsorPayload)
      .eq('id', existingSponsor.id)
      .select('*')
      .single();
    if (updSpErr) throw new Error(`Failed to update sponsor: ${updSpErr.message}`);
    sponsorRow = updatedSp;
  } else {
    const { data: insertedSp, error: insSpErr } = await supabaseAdmin
      .from('sponsors')
      .insert(sponsorPayload)
      .select('*')
      .single();
    if (insSpErr) throw new Error(`Failed to create sponsor: ${insSpErr.message}`);
    sponsorRow = insertedSp;
  }

  // Create placement assignments (idempotently — check existing first)
  const { data: existingAssigns } = await supabaseAdmin
    .from('sponsorship_assignments')
    .select('target_id, target_type')
    .eq('sponsor_id', sponsorRow.id);

  const existingKeys = new Set(
    (existingAssigns || []).map((a) => `${a.target_type}::${a.target_id}`)
  );

  const desiredAssignments = [];
  if (proposal.tier === 'town_supporter') {
    desiredAssignments.push({
      sponsor_id: sponsorRow.id,
      target_id: 'region',
      target_type: 'region',
    });
    const extraClubs = Array.isArray(proposal.target_community_ids)
      ? proposal.target_community_ids.filter((id) => id && id !== 'regional')
      : [];
    if (extraClubs.length > 0) {
      for (const cid of extraClubs) {
        desiredAssignments.push({
          sponsor_id: sponsorRow.id,
          target_id: cid,
          target_type: 'community',
        });
      }
    } else if (proposal.community_id && proposal.community_id !== 'regional') {
      desiredAssignments.push({
        sponsor_id: sponsorRow.id,
        target_id: proposal.community_id,
        target_type: 'community',
      });
    }
  } else if (proposal.tier === 'network_sponsor') {
    const chapterIds = Array.isArray(proposal.target_community_ids) && proposal.target_community_ids.length > 0
      ? proposal.target_community_ids.filter((id) => id && id !== 'regional')
      : proposal.community_id
        ? [proposal.community_id]
        : [];
    for (const cid of chapterIds) {
      desiredAssignments.push({
        sponsor_id: sponsorRow.id,
        target_id: cid,
        target_type: 'community',
      });
    }
  } else if (proposal.community_id) {
    desiredAssignments.push({
      sponsor_id: sponsorRow.id,
      target_id: proposal.community_id,
      target_type: 'community',
    });
  }

  const toInsert = desiredAssignments.filter(
    (a) => !existingKeys.has(`${a.target_type}::${a.target_id}`)
  );
  if (toInsert.length > 0) {
    const { error: assignErr } = await supabaseAdmin
      .from('sponsorship_assignments')
      .insert(toInsert);
    if (assignErr) throw new Error(`Failed to create sponsorship assignments: ${assignErr.message}`);
  }

  // Mark proposal active
  const { data: updatedProposal, error: propUpdErr } = await supabaseAdmin
    .from('partner_proposals')
    .update({
      status: 'active',
      sponsor_id: sponsorRow.id,
      stripe_checkout_session_id: stripeSessionId || proposal.stripe_checkout_session_id || null,
      stripe_subscription_id: stripeSubscriptionId || proposal.stripe_subscription_id || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', proposal.id)
    .select('*')
    .single();

  if (propUpdErr) throw new Error(`Failed to update proposal status: ${propUpdErr.message}`);

  // Notify proposer & community leader that sponsorship is live
  const commLabel = primaryComm?.name || 'local communities';
  const notificationsToInsert = [
    {
      user_id: proposal.proposer_user_id,
      type: 'community',
      title: `🎉 ${proposal.title} is now live!`,
      message: `Your sponsorship with ${commLabel} is active. View your live sponsor profile and monthly impact tracking.`,
      link: `/sponsors/${sponsorRow.id}`,
      is_read: false,
    },
  ];
  if (primaryComm?.leader_id && primaryComm.leader_id !== proposal.proposer_user_id) {
    notificationsToInsert.push({
      user_id: primaryComm.leader_id,
      type: 'community',
      title: `💚 New Live Sponsor: ${proposal.title}`,
      message: `${proposal.title} completed payment and is now live as an official supporter of ${commLabel}.`,
      link: `/community/${primaryComm.id}`,
      is_read: false,
    });
  }

  try {
    await supabaseAdmin.from('notifications').insert(notificationsToInsert);
  } catch (notifErr) {
    console.warn('Sponsor activation notification skipped:', notifErr?.message);
  }

  return {
    alreadyActive: false,
    sponsorId: sponsorRow.id,
    sponsor: sponsorRow,
    proposal: updatedProposal,
  };
}

export async function deactivateSponsorSubscription({
  supabaseAdmin,
  proposalId = null,
  stripeSubscriptionId = null,
}) {
  if (!supabaseAdmin) return;

  let sponsorId = null;
  if (proposalId) {
    const { data: prop } = await supabaseAdmin
      .from('partner_proposals')
      .select('id, sponsor_id')
      .eq('id', proposalId)
      .maybeSingle();
    if (prop) {
      sponsorId = prop.sponsor_id || null;
      await supabaseAdmin
        .from('partner_proposals')
        .update({ status: 'archived', updated_at: new Date().toISOString() })
        .eq('id', prop.id);
    }
  }

  if (!sponsorId && stripeSubscriptionId) {
    const { data: sp } = await supabaseAdmin
      .from('sponsors')
      .select('id, proposal_id')
      .eq('stripe_subscription_id', stripeSubscriptionId)
      .maybeSingle();
    if (sp) {
      sponsorId = sp.id;
      if (sp.proposal_id) {
        await supabaseAdmin
          .from('partner_proposals')
          .update({ status: 'archived', updated_at: new Date().toISOString() })
          .eq('id', sp.proposal_id);
      }
    }
  }

  if (sponsorId) {
    await supabaseAdmin.from('sponsorship_assignments').delete().eq('sponsor_id', sponsorId);
    await supabaseAdmin.from('sponsors').update({ status: 'cancelled' }).eq('id', sponsorId);
  }
}
