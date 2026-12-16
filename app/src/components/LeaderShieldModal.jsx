"use client";
import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  Check,
  DownloadSimple as Download,
  FileText,
  X,
  ArrowSquareOut as ExternalLink,
  WarningCircle as AlertCircle,
  CalendarBlank as Calendar,
  Trash,
  Info,
  Sparkle as Sparkles,
} from '@phosphor-icons/react';
import { useAppContext } from '../context/AppContext';
import { useToast } from './Toast';
import {
  UK_INSURANCE_DIRECTORY,
  FCA_DISCLAIMER,
  hasValidRecordedInsurance,
  isInsuranceExpiringSoon,
  generateSafetyDeclarationPdf,
  generateRamsPdf,
} from '../lib/insurance';
import BaseModal from './ui/BaseModal';

function formatDateInput(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
}

function formatReadableDate(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function LeaderShieldModal({ isOpen, onClose, community, leaderUser, onUpgradeSuccess }) {
  const { updateCommunity } = useAppContext();
  const { toast } = useToast();

  const isValidInsured = hasValidRecordedInsurance(community);
  const expiringSoon = isInsuranceExpiringSoon(community, 30);

  const [insurerName, setInsurerName] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState(false);

  useEffect(() => {
    if (!isOpen || !community) return;
    const valid = hasValidRecordedInsurance(community);
    setInsurerName(valid ? community.insurance_tier || '' : '');
    setPolicyNumber(valid ? community.insurance_policy_number || '' : '');
    setExpiryDate(valid ? formatDateInput(community.insurance_expires_at) : '');
    setEditingPolicy(!valid);
  }, [isOpen, community]);

  if (!isOpen || !community) return null;

  const handleSavePolicy = async (e) => {
    e.preventDefault();
    const cleanInsurer = insurerName.trim();
    const cleanPolicy = policyNumber.trim();
    if (!cleanInsurer || !cleanPolicy || !expiryDate) {
      toast.error('Missing Details', 'Please enter your UK insurer name, policy number, and expiry date.');
      return;
    }
    const expDateObj = new Date(`${expiryDate}T23:59:59Z`);
    if (Number.isNaN(expDateObj.getTime()) || expDateObj.getTime() <= Date.now()) {
      toast.error('Invalid Expiry Date', 'Please enter a future expiry date from your active insurance schedule.');
      return;
    }

    setSaving(true);
    try {
      await updateCommunity(community.id, {
        is_insured: true,
        insurance_tier: cleanInsurer,
        insurance_policy_number: cleanPolicy,
        insurance_expires_at: expDateObj.toISOString(),
      });
      setEditingPolicy(false);
      onUpgradeSuccess?.();
      toast.success('Insurance Recorded', 'Your independent Public Liability cover is saved in your Club Safety Vault.');
    } catch (err) {
      console.error('Save policy error:', err);
      toast.error('Could Not Save', err?.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearPolicy = async () => {
    setSaving(true);
    try {
      await updateCommunity(community.id, {
        is_insured: false,
        insurance_tier: null,
        insurance_policy_number: null,
        insurance_expires_at: null,
      });
      setInsurerName('');
      setPolicyNumber('');
      setExpiryDate('');
      setEditingPolicy(true);
      onUpgradeSuccess?.();
      toast.info('Insurance Cleared', 'Third-party insurance record removed from this club.');
    } catch (err) {
      console.error('Clear policy error:', err);
      toast.error('Could Not Clear', err?.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadSafetySummary = () => {
    try {
      generateSafetyDeclarationPdf({
        community,
        leaderName: leaderUser?.name || 'Community Leader',
      });
      toast.success('Safety Summary Saved', 'Venue Safety & Risk Management Summary PDF downloaded.');
    } catch (err) {
      console.error('Safety summary download error:', err);
      toast.error('Download Failed', 'Could not generate safety summary PDF.');
    }
  };

  const handleDownloadSampleRams = () => {
    try {
      generateRamsPdf({
        community,
        event: {
          title: `${community.name} Meetup`,
          date: new Date().toISOString().split('T')[0],
          time: '10:00',
          location: community.location_name || 'Local Meeting Point',
        },
        leaderName: leaderUser?.name || 'Community Leader',
      });
      toast.success('RAMS Template Saved', 'Free Event Risk Assessment PDF downloaded.');
    } catch (err) {
      console.error('RAMS download error:', err);
      toast.error('Download Failed', 'Could not generate RAMS template.');
    }
  };

  return (
    <BaseModal
      isOpen={Boolean(isOpen && community)}
      onClose={onClose}
      size="lg"
      variant="custom"
      closedby={saving ? 'none' : 'any'}
      preventClose={saving}
      ariaLabel="Club Safety & Insurance Vault"
      dialogStyle={{ width: 'min(620px, calc(100vw - 24px))' }}
    >
      <div
        className="more-modal-card"
        style={{
          width: '100%',
          maxHeight: '92dvh',
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          border: '1px solid var(--hairline-border-strong)',
          padding: '22px 22px max(22px, env(safe-area-inset-bottom)) 22px',
          position: 'relative',
        }}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          aria-label="Close Club Safety & Insurance Vault"
          className="more-modal-close"
          style={{ position: 'absolute', top: '16px', right: '16px', zIndex: 10 }}
        >
          <X size={20} />
        </button>

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', marginBottom: '18px', paddingRight: '36px' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              background: isValidInsured ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
              border: isValidInsured ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid rgba(245, 158, 11, 0.35)',
              color: isValidInsured ? '#10b981' : '#d97706',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <ShieldCheck size={24} weight="duotone" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: '1.3rem', color: 'var(--ink-primary)', fontWeight: 800, fontFamily: 'var(--font-heading)' }}>
                Club Safety &amp; Insurance Vault
              </h2>
              <span
                style={{
                  background: isValidInsured ? 'rgba(16, 185, 129, 0.15)' : 'var(--surface-elevated)',
                  color: isValidInsured ? '#10b981' : 'var(--ink-secondary)',
                  border: isValidInsured ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid var(--hairline-border)',
                  padding: '2px 9px',
                  borderRadius: '99px',
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                {isValidInsured ? (expiringSoon ? 'Renew Soon' : 'PLI Recorded') : 'Free Forever'}
              </span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
              Record your independent UK Public Liability policy, track renewal dates, and download free venue Risk Assessments (RAMS).
            </p>
          </div>
        </div>

        {/* Section 1: Independent PLI Record */}
        <div
          style={{
            background: 'var(--surface-elevated)',
            border: '1px solid var(--hairline-border)',
            borderRadius: '16px',
            padding: '16px',
            marginBottom: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-muted)' }}>
              1. Your Independent Public Liability Cover
            </div>
            {isValidInsured && !editingPolicy && (
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setEditingPolicy(true)}
                  className="btn btn-outline interactive-press"
                  style={{ padding: '4px 10px', fontSize: '0.74rem', borderRadius: '8px' }}
                >
                  Update Policy
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleClearPolicy}
                  className="btn btn-outline interactive-press"
                  style={{ padding: '4px 9px', fontSize: '0.74rem', borderRadius: '8px', color: 'var(--red-400)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <Trash size={12} /> Remove
                </button>
              </div>
            )}
          </div>

          {isValidInsured && !editingPolicy ? (
            <div>
              {expiringSoon && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '9px 12px',
                    borderRadius: '10px',
                    background: 'rgba(245, 158, 11, 0.12)',
                    border: '1px solid rgba(245, 158, 11, 0.35)',
                    color: '#d97706',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    marginBottom: '12px',
                  }}
                >
                  <AlertCircle size={16} style={{ flexShrink: 0 }} />
                  <span>Your recorded policy expires within 30 days. Renew with your insurer and update the expiry date here.</span>
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
                <div style={{ background: 'var(--surface-card)', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--hairline-border)' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--ink-muted)', textTransform: 'uppercase', fontWeight: 700 }}>UK Insurer / Broker</div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--ink-primary)', marginTop: '2px' }}>{community.insurance_tier}</div>
                </div>
                <div style={{ background: 'var(--surface-card)', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--hairline-border)' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--ink-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Policy Number</div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--ink-primary)', fontFamily: 'monospace', marginTop: '2px' }}>{community.insurance_policy_number}</div>
                </div>
                <div style={{ background: 'var(--surface-card)', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--hairline-border)' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--ink-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Valid Until</div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 700, color: expiringSoon ? '#d97706' : '#10b981', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Calendar size={14} /> {formatReadableDate(community.insurance_expires_at)}
                  </div>
                </div>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--ink-secondary)', marginTop: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Check size={14} color="#10b981" weight="bold" />
                <span>Your community &amp; event pages now display your recorded third-party cover until expiry.</span>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSavePolicy} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
                Already have Public Liability Insurance (via an insurer, broker, or governing body)? Record your policy details below to track renewal and display your Verified &amp; Insured Host badge.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '4px' }}>
                    Insurer or Broker *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Protectivity, Hiscox, Zurich"
                    value={insurerName}
                    onChange={(e) => setInsurerName(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 11px',
                      borderRadius: '10px',
                      background: 'var(--surface-card)',
                      border: '1px solid var(--hairline-border-strong)',
                      color: 'var(--ink-primary)',
                      fontSize: '0.84rem',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '4px' }}>
                    Policy Number *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="From your insurer schedule"
                    value={policyNumber}
                    onChange={(e) => setPolicyNumber(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 11px',
                      borderRadius: '10px',
                      background: 'var(--surface-card)',
                      border: '1px solid var(--hairline-border-strong)',
                      color: 'var(--ink-primary)',
                      fontSize: '0.84rem',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: 'var(--ink-primary)', marginBottom: '4px' }}>
                    Renewal / Expiry Date *
                  </label>
                  <input
                    type="date"
                    required
                    min={new Date().toISOString().split('T')[0]}
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 11px',
                      borderRadius: '10px',
                      background: 'var(--surface-card)',
                      border: '1px solid var(--hairline-border-strong)',
                      color: 'var(--ink-primary)',
                      fontSize: '0.84rem',
                      boxSizing: 'border-box',
                    }}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '2px' }}>
                {isValidInsured && (
                  <button
                    type="button"
                    onClick={() => setEditingPolicy(false)}
                    className="btn btn-outline interactive-press"
                    style={{ padding: '8px 14px', fontSize: '0.8rem', borderRadius: '10px' }}
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={saving}
                  className="btn btn-primary interactive-press"
                  style={{ padding: '9px 16px', fontSize: '0.82rem', fontWeight: 700, borderRadius: '10px' }}
                >
                  {saving ? 'Saving...' : 'Save Independent Policy'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Section 2: Independent FCA-Regulated UK Insurers */}
        <div
          style={{
            background: 'var(--surface-elevated)',
            border: '1px solid var(--hairline-border)',
            borderRadius: '16px',
            padding: '16px',
            marginBottom: '16px',
          }}
        >
          <div style={{ fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-muted)', marginBottom: '6px' }}>
            2. Need Club, Activity, or Event Cover?
          </div>
          <p style={{ margin: '0 0 10px', fontSize: '0.79rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
            If a council, church hall, or venue asks for Public Liability Insurance (or you teach paid fitness/wellness sessions needing Professional Indemnity), compare cover directly with FCA-regulated UK specialists:
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '8px', marginBottom: '12px' }}>
            {UK_INSURANCE_DIRECTORY.map((item) => (
              <a
                key={item.id}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="interactive-press"
                style={{
                  textDecoration: 'none',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border)',
                  borderRadius: '12px',
                  padding: '11px 12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: '8px',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--ink-primary)' }}>{item.name}</div>
                  <div style={{ fontSize: '0.73rem', color: 'var(--ink-secondary)', lineHeight: 1.35, marginTop: '2px' }}>{item.bestFor}</div>
                </div>
                <ExternalLink size={14} color="var(--brand-accent)" style={{ flexShrink: 0, marginTop: '2px' }} />
              </a>
            ))}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
              padding: '10px 12px',
              borderRadius: '10px',
              background: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid rgba(16, 185, 129, 0.24)',
              fontSize: '0.76rem',
              color: 'var(--ink-secondary)',
              lineHeight: 1.45,
            }}
          >
            <Sparkles size={15} color="#10b981" style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>
              <strong style={{ color: 'var(--ink-primary)' }}>Tip — Fund cover without paying out of pocket:</strong> One £15/mo local Club Supporter routes <strong>£144/year (80%)</strong> straight into your club fund — often enough to pay an annual grassroots PLI policy.
            </span>
          </div>
        </div>

        {/* Section 3: Free Venue & Council Safety Downloads */}
        <div
          style={{
            background: 'var(--surface-elevated)',
            border: '1px solid var(--hairline-border)',
            borderRadius: '16px',
            padding: '16px',
            marginBottom: '14px',
          }}
        >
          <div style={{ fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--ink-muted)', marginBottom: '10px' }}>
            3. Free Venue &amp; Council Safety Packs (Included for All Clubs)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
            <button
              type="button"
              onClick={handleDownloadSampleRams}
              className="btn btn-primary interactive-press"
              style={{
                padding: '11px 14px',
                borderRadius: '11px',
                fontWeight: 700,
                fontSize: '0.84rem',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px',
              }}
            >
              <FileText size={16} /> Download RAMS Template (PDF)
            </button>
            <button
              type="button"
              onClick={handleDownloadSafetySummary}
              className="btn btn-outline interactive-press"
              style={{
                padding: '11px 14px',
                borderRadius: '11px',
                fontWeight: 700,
                fontSize: '0.84rem',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '7px',
              }}
            >
              <Download size={16} /> Download Venue Safety Summary
            </button>
          </div>
        </div>

        {/* Clear FCA Disclaimer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '8px',
            padding: '10px 12px',
            borderRadius: '10px',
            background: 'var(--surface-card)',
            border: '1px solid var(--hairline-border)',
            fontSize: '0.72rem',
            color: 'var(--ink-muted)',
            lineHeight: 1.45,
          }}
        >
          <Info size={14} style={{ flexShrink: 0, marginTop: '2px' }} />
          <span>{FCA_DISCLAIMER}</span>
        </div>
      </div>
    </BaseModal>
  );
}
