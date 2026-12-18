"use client";
import { useEffect, useRef, useState } from 'react';
import {
  WarningCircle as AlertCircle,
  ArrowSquareOut as ExternalLink,
  Money as Banknote,
  Check,
  CheckCircle as CheckCircle2,
  CreditCard,
  CrownSimple as Crown,
  Heart,
  Info,
  CurrencyGbp as PoundSterling,
  ShoppingBag,
  TrendUp as TrendingUp,
  X,
} from '@phosphor-icons/react';
import { StatCard } from './DashboardShared';
import { getEnabledModules, sanitizeExternalUrl } from '../../lib/communityExtras';

export default function FinanceTab({
  community,
  user = null,
  onOpenModules,
  updateCommunity,
  toast,
  stats,
  stripeConnected,
  isConnectingStripe,
  handleConnectStripe,
  isShieldActive,
  subscriptionPrice,
  setSubscriptionPrice,
  handleSaveSubscriptionPrice,
  showSubscriptionInfo,
  setShowSubscriptionInfo,
  publishedEvents,
  getEventRevenue,
}) {
  const isPrimaryLeader = Boolean(
    !user ||
    user.isAdmin ||
    !community?.leader_id ||
    community.leader_id === user.id ||
    community.creator_id === user.id ||
    community.creatorId === user.id
  );
  const [financeEventFilter, setFinanceEventFilter] = useState('paid'); // 'paid' | 'all'
  const [donateUrlDraft, setDonateUrlDraft] = useState(community?.donate_url || '');
  const [shopUrlDraft, setShopUrlDraft] = useState(community?.shop_url || '');
  const [supportPitchDraft, setSupportPitchDraft] = useState(community?.support_pitch || '');
  const [savingSupport, setSavingSupport] = useState(false);
  const supportCardRef = useRef(null);
  const donateInputRef = useRef(null);

  useEffect(() => {
    setDonateUrlDraft(community?.donate_url || '');
    setShopUrlDraft(community?.shop_url || '');
    setSupportPitchDraft(community?.support_pitch || '');
  }, [community?.id, community?.donate_url, community?.shop_url, community?.support_pitch]);

  const validDonateUrl = sanitizeExternalUrl(donateUrlDraft);
  const validShopUrl = sanitizeExternalUrl(shopUrlDraft);
  const hasSavedLinks = Boolean(sanitizeExternalUrl(community?.donate_url) || sanitizeExternalUrl(community?.shop_url));

  const focusSupportLinksCard = () => {
    supportCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      donateInputRef.current?.focus();
    }, 220);
  };

  const handleSaveSupportLinks = async () => {
    if (!community?.id || typeof updateCommunity !== 'function') return;
    const rawDonate = donateUrlDraft.trim();
    const rawShop = shopUrlDraft.trim();
    const cleanDonate = rawDonate ? sanitizeExternalUrl(rawDonate) : '';
    const cleanShop = rawShop ? sanitizeExternalUrl(rawShop) : '';
    if (rawDonate && !cleanDonate) {
      toast?.error?.('Invalid Donate URL', 'Please enter a valid web link (e.g. https://www.justgiving.com/...).');
      return;
    }
    if (rawShop && !cleanShop) {
      toast?.error?.('Invalid Shop URL', 'Please enter a valid web link (e.g. https://yourclub.co.uk/shop).');
      return;
    }
    setSavingSupport(true);
    try {
      const currentMods = getEnabledModules(community);
      const nextMods = currentMods.includes('fundraising') ? currentMods : [...currentMods, 'fundraising'];
      await updateCommunity(community.id, {
        enabled_modules: nextMods,
        support_enabled: true,
        support_pitch: supportPitchDraft.trim(),
        donate_url: cleanDonate,
        shop_url: cleanShop,
      });
      setDonateUrlDraft(cleanDonate);
      setShopUrlDraft(cleanShop);
      toast?.success?.('Donate & Merch Links Saved ✓', 'Your links are now live on your public community page.');
    } catch (err) {
      toast?.error?.('Save Failed', err?.message || 'Could not save support links.');
    } finally {
      setSavingSupport(false);
    }
  };

  const eventRows = (publishedEvents || []).map((event) => ({ event, ev: getEventRevenue(event) }));
  const paidRows = eventRows.filter(({ ev }) => ev.price > 0 || ev.revenue > 0);
  const visibleRows = financeEventFilter === 'paid' ? paidRows : eventRows;
  const isFreeClub =
    !stripeConnected &&
    (stats?.totalRevenue || 0) === 0 &&
    paidRows.length === 0 &&
    (String(community?.cost || 'Free').toLowerCase() === 'free' || !(Number(community?.subscription_price) > 0));

  return (
    <div style={{ padding: '0 20px', paddingBottom: '40px' }}>
      {/* Structured Tab Header */}
      <div style={{ marginBottom: '16px', paddingTop: '4px' }}>
        <h2 style={{ margin: 0, fontFamily: 'var(--font-heading)', fontSize: '1.35rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
          Club Fund &amp; Payouts
        </h2>
        <p style={{ margin: '4px 0 0', fontFamily: 'var(--font-body)', fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
          Connect Stripe for paid tickets, 0%-fee club donations, or 80/20 local sponsorships — always optional for free clubs.
        </p>
      </div>
      {/* Bank Payouts — Pinned at Top */}
      <div
        className="glass-panel"
        style={{
          padding: stripeConnected ? '16px 20px' : '22px',
          marginBottom: '18px',
          border: stripeConnected ? '1px solid rgba(16,185,129,0.28)' : '1.5px solid rgba(235, 87, 56, 0.38)',
          borderRadius: '18px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: stripeConnected ? '14px' : '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: stripeConnected ? 'rgba(16,185,129,0.14)' : 'rgba(235, 87, 56,0.12)',
                border: stripeConnected ? '1px solid rgba(16,185,129,0.3)' : '1px solid rgba(235, 87, 56,0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <PoundSterling size={19} color={stripeConnected ? '#34d399' : 'var(--teal-400)'} />
            </div>
            <div>
              <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--ink-primary)' }}>Bank Payouts</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                Automated UK Faster Payments directly to your bank via Stripe
              </div>
            </div>
          </div>
          {stripeConnected ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '5px 11px',
                  borderRadius: '99px',
                  background: 'rgba(16,185,129,0.15)',
                  border: '1px solid rgba(16,185,129,0.3)',
                  color: '#34d399',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                }}
              >
                <CheckCircle2 size={14} /> Bank Connected
              </div>
              <button
                onClick={() => handleConnectStripe('manage')}
                disabled={isConnectingStripe || !isPrimaryLeader}
                title={!isPrimaryLeader ? 'Only the Primary Leader can manage Stripe bank payouts' : undefined}
                className="interactive-press"
                style={{
                  padding: '7px 12px',
                  borderRadius: '8px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border-strong)',
                  color: 'var(--ink-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: !isPrimaryLeader ? 'not-allowed' : 'pointer',
                  opacity: !isPrimaryLeader ? 0.55 : 1,
                }}
              >
                {!isPrimaryLeader ? '🔒 Primary Leader Only' : isConnectingStripe ? 'Opening Payouts...' : 'Manage Payouts'}
              </button>
            </div>
          ) : (
            <div
              style={{
                padding: '5px 11px',
                borderRadius: '99px',
                background: isFreeClub ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245,158,11,0.12)',
                border: isFreeClub ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(245,158,11,0.3)',
                color: isFreeClub ? '#10b981' : '#fbbf24',
                fontSize: '0.76rem',
                fontWeight: 700,
              }}
            >
              {isFreeClub ? 'Optional for Free Clubs' : 'Setup Required'}
            </div>
          )}
        </div>

        {stripeConnected ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
            <div style={{ background: 'var(--surface-elevated)', padding: '12px 14px', borderRadius: '12px', border: '1px solid var(--hairline-border)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '3px' }}>This Month (Est. Net)</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--brand-accent)' }}>
                £{((stats.monthRevenue || 0) * 0.95).toFixed(2)}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>After 5% platform fee</div>
            </div>
            <div style={{ background: 'var(--surface-elevated)', padding: '12px 14px', borderRadius: '12px', border: '1px solid var(--hairline-border)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '3px' }}>All-Time (Est. Net)</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--ink-primary)' }}>
                £{((stats.totalRevenue || 0) * 0.95).toFixed(2)}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                95% Leader share
              </div>
            </div>
            <div style={{ background: 'var(--surface-elevated)', padding: '12px 14px', borderRadius: '12px', border: '1px solid var(--hairline-border)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '3px' }}>Platform Split</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#2563eb' }}>
                95% / 5%
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--ink-secondary)', marginTop: '2px' }}>
                Flat 5% on paid tickets (£0 buyer fee)
              </div>
            </div>
          </div>
        ) : (
          <div
            style={{
              padding: '16px',
              borderRadius: '14px',
              background: isFreeClub
                ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(56, 189, 248, 0.04) 100%)'
                : 'linear-gradient(135deg, rgba(235, 87, 56, 0.08) 0%, rgba(235, 87, 56, 0.03) 100%)',
              border: isFreeClub ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid rgba(235, 87, 56,0.2)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <p style={{ color: 'var(--ink-secondary)', margin: 0, fontSize: '0.86rem', lineHeight: 1.5 }}>
              {isFreeClub ? (
                <>
                  <strong style={{ color: 'var(--ink-primary)' }}>Free clubs never need Stripe.</strong> Connect a UK bank account anytime in 2 minutes if you&apos;d like to accept{' '}
                  <strong style={{ color: 'var(--ink-primary)' }}>0%-fee direct club donations</strong>,{' '}
                  <strong style={{ color: 'var(--ink-primary)' }}>80/20 local sponsorships</strong>, or occasional paid events.
                </>
              ) : (
                <>
                  Connect your UK bank account in under 2 minutes to sell paid tickets or memberships. You keep{' '}
                  <strong style={{ color: 'var(--ink-primary)' }}>95%</strong> of every paid sale with £0 booking fees added for attendees; standard Stripe card fees (~1.5% + 20p UK) are deducted directly by Stripe. Free events always cost £0.
                </>
              )}
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                onClick={handleConnectStripe}
                disabled={isConnectingStripe || !isPrimaryLeader}
                title={!isPrimaryLeader ? 'Only the Primary Leader can connect a Stripe bank payout account' : undefined}
                className="btn btn-primary interactive-press"
                style={{
                  padding: '10px 18px',
                  borderRadius: '11px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  fontSize: '0.86rem',
                  fontWeight: 700,
                  color: '#FFFFFF',
                  cursor: isConnectingStripe || !isPrimaryLeader ? 'not-allowed' : 'pointer',
                  opacity: !isPrimaryLeader ? 0.55 : 1,
                }}
              >
                <PoundSterling size={16} />
                {!isPrimaryLeader
                  ? '🔒 Primary Leader Only'
                  : isConnectingStripe
                    ? 'Opening Stripe...'
                    : isFreeClub
                      ? 'Connect Bank (Optional)'
                      : 'Register Payout Account'}
              </button>
              <button
                type="button"
                onClick={focusSupportLinksCard}
                className="btn btn-outline interactive-press"
                style={{ padding: '10px 14px', borderRadius: '11px', fontSize: '0.82rem', fontWeight: 700 }}
              >
                Donate / JustGiving &amp; Merch Links ↓
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Inline Donate, JustGiving & Merch Links Card */}
      <div
        ref={supportCardRef}
        className="glass-panel"
        style={{
          padding: '20px',
          marginBottom: '18px',
          borderRadius: '18px',
          border: hasSavedLinks ? '1px solid rgba(245, 158, 11, 0.32)' : '1px solid var(--hairline-border)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '10px',
                background: 'rgba(245, 158, 11, 0.14)',
                border: '1px solid rgba(245, 158, 11, 0.3)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Heart size={18} color="#f59e0b" weight="fill" />
            </div>
            <div>
              <div style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                Donate, JustGiving &amp; Merch Links
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)' }}>
                Link your JustGiving / charity donation page or club shop directly on your public community page
              </div>
            </div>
          </div>
          <span
            style={{
              padding: '4px 10px',
              borderRadius: '99px',
              fontSize: '0.72rem',
              fontWeight: 700,
              background: hasSavedLinks ? 'rgba(16, 185, 129, 0.14)' : 'var(--surface-elevated)',
              border: hasSavedLinks ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid var(--hairline-border)',
              color: hasSavedLinks ? '#10b981' : 'var(--ink-muted)',
            }}
          >
            {hasSavedLinks ? 'Live on Club Page ✓' : 'Optional'}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-secondary)', marginBottom: '4px' }}>
              Support Pitch (shown above buttons on your club page)
            </label>
            <input
              type="text"
              value={supportPitchDraft}
              onChange={(e) => setSupportPitchDraft(e.target.value)}
              placeholder="e.g. Always free to attend — help fund safety kit, hot brews & community wellbeing"
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: '10px',
                border: '1px solid var(--hairline-border-strong)',
                background: 'var(--surface-elevated)',
                color: 'var(--ink-primary)',
                fontSize: '0.84rem',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '10px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-secondary)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <Heart size={13} color="#f59e0b" /> Donate / JustGiving URL
                </label>
                {validDonateUrl && (
                  <a
                    href={validDonateUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ fontSize: '0.72rem', fontWeight: 700, color: '#38bdf8', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                  >
                    Open Link <ExternalLink size={11} />
                  </a>
                )}
              </div>
              <input
                ref={donateInputRef}
                type="url"
                value={donateUrlDraft}
                onChange={(e) => setDonateUrlDraft(e.target.value)}
                placeholder="https://www.justgiving.com/..."
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--hairline-border-strong)',
                  background: 'var(--surface-elevated)',
                  color: 'var(--ink-primary)',
                  fontSize: '0.84rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-secondary)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <ShoppingBag size={13} color="var(--brand-accent)" /> Merch / Kit Shop URL
                </label>
                {validShopUrl && (
                  <a
                    href={validShopUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ fontSize: '0.72rem', fontWeight: 700, color: '#38bdf8', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                  >
                    Open Link <ExternalLink size={11} />
                  </a>
                )}
              </div>
              <input
                type="url"
                value={shopUrlDraft}
                onChange={(e) => setShopUrlDraft(e.target.value)}
                placeholder="https://yourclub.co.uk/shop"
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--hairline-border-strong)',
                  background: 'var(--surface-elevated)',
                  color: 'var(--ink-primary)',
                  fontSize: '0.84rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', paddingTop: '2px' }}>
            <button
              type="button"
              disabled={savingSupport}
              onClick={handleSaveSupportLinks}
              className="btn btn-primary interactive-press"
              style={{ padding: '9px 16px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: 800, color: '#FFFFFF' }}
            >
              {savingSupport ? 'Saving...' : 'Save Donate & Merch Links'}
            </button>
            {typeof onOpenModules === 'function' && (
              <button
                type="button"
                onClick={onOpenModules}
                className="btn btn-outline interactive-press"
                style={{ padding: '9px 13px', borderRadius: '10px', fontSize: '0.78rem', fontWeight: 700 }}
              >
                Module Toggle in Modules →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Revenue Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
        <StatCard value={`£${stats.totalRevenue || 0}`} label="All-Time Revenue" icon={PoundSterling} color="#f59e0b" accent="#f59e0b" />
        <StatCard value={`£${stats.monthRevenue || 0}`} label="This Month" icon={TrendingUp} color="#22c55e" accent="#22c55e" />
      </div>

      {/* Online Tickets vs Walk-In Cash Reconciliation Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '22px' }}>
        <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '14px', padding: '14px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ink-muted)' }}>Online Tickets (Stripe)</span>
            <CreditCard size={14} color="var(--brand-accent)" />
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--ink-primary)', fontFamily: 'var(--font-heading)' }}>
            £{stats.onlineTicketRevenue || 0}
          </div>
        </div>
        <div style={{ background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '14px', padding: '14px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--ink-muted)' }}>Walk-In Cash Logged</span>
            <Banknote size={14} color="#16a34a" />
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--ink-primary)', fontFamily: 'var(--font-heading)' }}>
            £{stats.walkInCashRevenue || 0}
            {(stats.walkInCashCount || 0) > 0 && (
              <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--ink-secondary)', marginLeft: '6px' }}>
                ({stats.walkInCashCount} walk-in{stats.walkInCashCount === 1 ? '' : 's'})
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Community Subscription Pricing */}
      <div className="glass-panel" style={{ padding: '24px', marginBottom: '20px', borderRadius: '20px', border: '1px solid var(--hairline-border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Crown size={18} color="#f59e0b" />
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)' }}>Community Subscription</h3>
            <button
              type="button"
              onClick={() => setShowSubscriptionInfo(true)}
              className="interactive-press"
              title="How does community subscription work? Click for full financial breakdown"
              style={{
                background: 'rgba(235, 87, 56, 0.15)',
                border: '1px solid rgba(235, 87, 56, 0.35)',
                borderRadius: '50%',
                width: '18px',
                height: '18px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--teal-400)',
                cursor: 'pointer',
                padding: 0,
              }}
            >
              <Info size={11} />
            </button>
          </div>
          {Number(subscriptionPrice) > 0 && (
            <span style={{ fontSize: '0.75rem', padding: '3px 10px', borderRadius: '99px', background: 'rgba(245, 158, 11, 0.15)', color: '#fbbf24', border: '1px solid rgba(245, 158, 11, 0.3)', fontWeight: 700 }}>
              Paid Community Active
            </span>
          )}
        </div>

        <p style={{ color: 'var(--ink-secondary)', fontSize: '0.85rem', marginBottom: '16px', lineHeight: 1.5 }}>
          Set a monthly price for your community. New members will be asked to pay before joining. Existing members are not affected.
        </p>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '16px' }}>
          <span style={{ color: 'var(--ink-secondary)', fontSize: '1.2rem', fontWeight: 700 }}>£</span>
          <input
            type="number"
            value={subscriptionPrice}
            onChange={(e) => setSubscriptionPrice(e.target.value)}
            placeholder="0"
            min="0"
            step="1"
            style={{ flex: 1, background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', borderRadius: '10px', padding: '14px', color: 'var(--ink-primary)', fontSize: '1.1rem', fontWeight: 600 }}
          />
          <span style={{ color: 'var(--ink-secondary)', fontSize: '0.85rem' }}>/ month</span>
        </div>

        {Number(subscriptionPrice) > 0 && (
          <div style={{ background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '14px', padding: '16px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.04em' }}>
                Subscription Revenue Breakdown
              </span>
              <button
                type="button"
                onClick={() => setShowSubscriptionInfo(true)}
                style={{ background: 'transparent', border: 'none', color: 'var(--teal-400)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
              >
                How it works →
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-secondary)' }}>
                <span>Member Monthly Dues:</span>
                <span style={{ fontWeight: 600, color: 'var(--ink-primary)' }}>£{Number(subscriptionPrice).toFixed(2)} / mo</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#16a34a' }}>
                <span>Your Club Fund ({isShieldActive ? '98% Pro' : '95% standard / 98% Pro'}):</span>
                <span style={{ fontWeight: 700 }}>+£{(Number(subscriptionPrice) * (isShieldActive ? 0.98 : 0.95)).toFixed(2)} / member</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--ink-secondary)', fontSize: '0.8rem' }}>
                <span>Platform Fee (5% standard / 2% Pro, excl. Stripe card fee):</span>
                <span>£{(Number(subscriptionPrice) * (isShieldActive ? 0.02 : 0.05)).toFixed(2)}</span>
              </div>
              <div style={{ borderTop: '1px solid var(--hairline-border)', paddingTop: '8px', marginTop: '4px', display: 'flex', justifyContent: 'space-between', color: 'var(--teal-300)', fontSize: '0.8rem' }}>
                <span>Estimated Annual (20 active members):</span>
                <span style={{ fontWeight: 700 }}>£{(Number(subscriptionPrice) * (isShieldActive ? 0.98 : 0.95) * 20 * 12).toLocaleString()}/year to your fund</span>
              </div>
            </div>
          </div>
        )}

        {Number(subscriptionPrice) > 0 && (
          !stripeConnected ? (
            <div style={{ background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.25)', borderRadius: '12px', padding: '14px', marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                <AlertCircle size={18} color="#f87171" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--red-400)' }}>Payout Account Required</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', marginTop: '2px', lineHeight: 1.4 }}>
                    To charge £{subscriptionPrice}/month, register your UK bank account so recurring member payments transfer to you automatically.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleConnectStripe()}
                disabled={isConnectingStripe}
                className="btn btn-primary interactive-press"
                style={{ padding: '8px 16px', borderRadius: '10px', fontSize: '0.82rem', fontWeight: 700, color: '#FFFFFF', alignSelf: 'flex-start' }}
              >
                {isConnectingStripe ? 'Opening Stripe...' : 'Connect Bank Payouts'}
              </button>
            </div>
          ) : (
            <div style={{ background: 'rgba(235, 87, 56, 0.08)', border: '1px solid rgba(235, 87, 56, 0.25)', borderRadius: '12px', padding: '12px 14px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <CheckCircle2 size={16} color="var(--teal-400)" style={{ flexShrink: 0 }} />
              <div style={{ fontSize: '0.78rem', color: 'var(--teal-200)', lineHeight: 1.4 }}>
                <strong>✓ Bank Payouts Active (Faster Payments):</strong> Monthly subscription revenue transfers automatically to your registered UK bank account.
              </div>
            </div>
          )
        )}

        <button onClick={handleSaveSubscriptionPrice} className="btn btn-primary interactive-press" style={{ width: '100%', padding: '14px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
          <Check size={16} /> Save Pricing
        </button>
      </div>

      {/* Subscription Explanation Modal */}
      {showSubscriptionInfo && (
        <div
          onClick={() => setShowSubscriptionInfo(false)}
          style={{ position: 'fixed', inset: 0, zIndex: 99999, background: 'rgba(18, 18, 18, 0.85)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: 'var(--slate-900)', border: '1px solid var(--hairline-border-strong)', borderRadius: '20px', maxWidth: '520px', width: '100%', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px', maxHeight: '90vh', overflowY: 'auto', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--ink-primary)', fontFamily: 'var(--font-heading)' }}>
                  Community Subscription Breakdown
                </h3>
                <p style={{ fontSize: '0.82rem', color: 'var(--ink-secondary)', margin: '4px 0 0' }}>
                  How member subscription fees and payouts work
                </p>
              </div>
              <button
                onClick={() => setShowSubscriptionInfo(false)}
                className="interactive-press"
                style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border-strong)', color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '12px', padding: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--ink-primary)' }}>1. Member Monthly Dues</div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#38bdf8' }}>£{Number(subscriptionPrice || 20).toFixed(2)}/mo</div>
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', margin: 0, lineHeight: 1.45 }}>
                  Billed securely to members every 30 days via card or direct debit. Existing community members remain unaffected when you update pricing.
                </p>
              </div>

              <div style={{ background: 'rgba(235, 87, 56, 0.08)', border: '1px solid rgba(235, 87, 56, 0.25)', borderRadius: '12px', padding: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--brand-accent)' }}>2. Your Community Fund (95% standard / 98% Pro)</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#34d399' }}>
                    +£{(Number(subscriptionPrice || 20) * 0.95).toFixed(2)}/mo
                  </div>
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', margin: 0, lineHeight: 1.45 }}>
                  Credited directly to your community treasury. Transfers automatically to your UK bank account via Faster Payments. Use it to buy group equipment, subsidise member tickets, or cover venue hire.
                </p>
              </div>

              <div style={{ background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '12px', padding: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--ink-primary)' }}>3. More Platform Fee (5% standard / 2% Pro)</div>
                  <div style={{ fontSize: '0.95rem', fontWeight: 800, color: '#7c3aed' }}>
                    £{(Number(subscriptionPrice || 20) * (isShieldActive ? 0.02 : 0.05)).toFixed(2)}/mo
                  </div>
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', margin: 0, lineHeight: 1.45 }}>
                  Covers automated recurring billing, member access controls, and platform infrastructure. Standard Stripe card processing (~1.5% + 20p UK) is deducted directly by Stripe. Leader Pro cuts the platform fee from 5% to 2%.
                </p>
              </div>
            </div>

            <button
              onClick={() => setShowSubscriptionInfo(false)}
              className="btn btn-primary interactive-press"
              style={{ width: '100%', padding: '12px', borderRadius: '12px', fontWeight: 700, fontSize: '0.9rem' }}
            >
              Got it, thanks!
            </button>
          </div>
        </div>
      )}

      {/* Revenue Per Event — Paid Only default with All toggle */}
      <div style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '10px', paddingLeft: '4px', flexWrap: 'wrap' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Revenue by Event
          </div>
          <div style={{ display: 'inline-flex', background: 'var(--surface-card)', border: '1px solid var(--hairline-border)', borderRadius: '9px', padding: '2px', gap: '2px' }}>
            {[
              { id: 'paid', label: `Paid Only (${paidRows.length})` },
              { id: 'all', label: `All (${eventRows.length})` },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFinanceEventFilter(opt.id)}
                style={{
                  padding: '4px 10px',
                  borderRadius: '7px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  background: financeEventFilter === opt.id ? 'var(--brand-accent)' : 'transparent',
                  color: financeEventFilter === opt.id ? '#FFFFFF' : 'var(--ink-secondary)',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {visibleRows.length > 0 ? (
            visibleRows.map(({ event, ev }) => (
              <div key={event.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '14px', background: 'var(--surface-elevated)', border: '1px solid var(--hairline-border)', borderRadius: '12px' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--ink-primary)', marginBottom: '2px' }}>{event.title}</div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ink-muted)' }}>{ev.rsvpCount} tickets × £{ev.price}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontWeight: 700, color: ev.revenue > 0 ? '#f59e0b' : 'var(--ink-muted)', fontSize: '1rem' }}>£{ev.revenue}</div>
                  <div style={{ fontSize: '0.65rem', color: 'var(--ink-muted)' }}>{ev.price > 0 ? 'Paid' : 'Free'}</div>
                </div>
              </div>
            ))
          ) : (
            <div style={{ padding: '28px 20px', textAlign: 'center', background: 'var(--surface-elevated)', borderRadius: '14px', border: '1px dashed var(--hairline-border-strong)' }}>
              <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--ink-primary)', marginBottom: '4px' }}>
                {eventRows.length > 0 ? 'No paid events yet' : 'No events yet'}
              </div>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--ink-secondary)' }}>
                {eventRows.length > 0
                  ? 'All your events so far are free. Switch to "All" above to view them, or add a ticket price when creating your next event.'
                  : 'Create your first event to start engaging with your community.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
