"use client";
import { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  Eye,
  ChatCircle as MessageCircle,
  DownloadSimple as Download,
  Trash as Trash2,
  Check,
  Key as KeyRound,
  UserMinus as UserX,
  DeviceMobile as Smartphone,
  SignOut as LogOut,
  ShieldCheck,
} from '@phosphor-icons/react';
import { useRouter as useNavigate } from 'next/navigation';
import { useAppContext } from '../../../src/context/AppContext';
import { useAuth } from '../../../src/context/AuthContext';
import { useToast } from '../../../src/components/Toast';
import AppHeader from '../../../src/components/AppHeader';
import {
  deleteUserAction,
  getBlockedUsersAction,
  unblockUserAction,
  exportMyDataAction,
} from '../../../src/lib/actions';
import { supabase } from '../../../src/lib/supabaseClient';
import { resolveUserAvatar } from '../../../src/lib/avatar';

export default function SecuritySettings() {
  const navigate = useNavigate();
  const { user, isLoading, updateUser, refreshBlockedUsers } = useAppContext();
  const { signOut, authUser } = useAuth();
  const { toast } = useToast();

  const accountEmail = authUser?.email || user?.email || '';

  const [visibility, setVisibility] = useState(user?.privacy_visibility || 'public');
  const [dmLimit, setDmLimit] = useState(user?.privacy_dms || 'everyone');
  const [showActivity, setShowActivity] = useState(user?.privacy_activity !== false);
  const [isExporting, setIsExporting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [isSendingReset, setIsSendingReset] = useState(false);
  const [isSigningOutAll, setIsSigningOutAll] = useState(false);

  // Blocked users state
  const [blockedUsers, setBlockedUsers] = useState([]);
  const [loadingBlocks, setLoadingBlocks] = useState(false);
  const [unblockingId, setUnblockingId] = useState(null);

  // 2FA (TOTP MFA) state
  const [mfaFactors, setMfaFactors] = useState([]);
  const [loadingMfa, setLoadingMfa] = useState(false);
  const [enrollingMfa, setEnrollingMfa] = useState(false);
  const [mfaSetup, setMfaSetup] = useState(null); // { factorId, qrCode, secret }
  const [mfaCode, setMfaCode] = useState('');
  const [verifyingMfa, setVerifyingMfa] = useState(false);
  const [removingFactorId, setRemovingFactorId] = useState(null);

  useEffect(() => {
    if (!user) return;
    setVisibility(user.privacy_visibility || 'public');
    setDmLimit(user.privacy_dms || 'everyone');
    setShowActivity(user.privacy_activity !== false);
  }, [user]);

  const loadBlockedList = useCallback(async () => {
    if (!user?.id) return;
    setLoadingBlocks(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) return;
      const res = await getBlockedUsersAction(session.access_token);
      setBlockedUsers(res?.blockedUsers || []);
    } catch {
      // Non-fatal
    } finally {
      setLoadingBlocks(false);
    }
  }, [user?.id]);

  const loadMfaFactors = useCallback(async () => {
    if (!user?.id || !supabase.auth?.mfa?.listFactors) return;
    setLoadingMfa(true);
    try {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (!error && data) {
        const verified = (data.totp || []).filter((f) => f.status === 'verified');
        setMfaFactors(verified);
      }
    } catch {
      // MFA may be disabled on the Auth project
    } finally {
      setLoadingMfa(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    loadBlockedList();
    loadMfaFactors();
  }, [user?.id, loadBlockedList, loadMfaFactors]);

  const handleSavePrivacy = async (key, value) => {
    if (!user?.id) return;
    const prevVisibility = visibility;
    const prevDm = dmLimit;
    const prevActivity = showActivity;
    try {
      if (key === 'visibility') setVisibility(value);
      if (key === 'dmLimit') setDmLimit(value);
      if (key === 'activity') setShowActivity(value);

      const dbKey =
        key === 'dmLimit'
          ? 'privacy_dms'
          : key === 'activity'
            ? 'privacy_activity'
            : `privacy_${key}`;
      await updateUser(user.id, { [dbKey]: value });
      toast.success('Privacy updated');
    } catch (err) {
      setVisibility(prevVisibility);
      setDmLimit(prevDm);
      setShowActivity(prevActivity);
      toast.error('Failed to update privacy', err?.message || 'Please try again.');
    }
  };

  const handleUnblockUser = async (targetUser) => {
    if (!targetUser?.id || unblockingId) return;
    setUnblockingId(targetUser.id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Please sign in again.');
      await unblockUserAction(targetUser.id, session.access_token);
      setBlockedUsers((prev) => prev.filter((u) => u.id !== targetUser.id));
      if (typeof refreshBlockedUsers === 'function') {
        await refreshBlockedUsers();
      }
      toast.success('User unblocked', `${targetUser.name} can now interact with you again.`);
    } catch (err) {
      toast.error('Could not unblock user', err?.message || 'Please try again.');
    } finally {
      setUnblockingId(null);
    }
  };

  const handleStartMfaSetup = async () => {
    if (enrollingMfa || !supabase.auth?.mfa?.enroll) return;
    setEnrollingMfa(true);
    try {
      // Clean up any abandoned unverified factors first
      const { data: existing } = await supabase.auth.mfa.listFactors();
      const unverified = (existing?.all || []).filter(
        (f) => f.factor_type === 'totp' && f.status !== 'verified'
      );
      for (const f of unverified) {
        try {
          await supabase.auth.mfa.unenroll({ factorId: f.id });
        } catch {}
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'More Community Authenticator',
      });
      if (error) throw error;
      setMfaSetup({
        factorId: data.id,
        qrCode: data.totp?.qr_code || '',
        secret: data.totp?.secret || '',
      });
      setMfaCode('');
    } catch (err) {
      toast.error('2FA setup unavailable', err?.message || 'Could not start authenticator setup.');
    } finally {
      setEnrollingMfa(false);
    }
  };

  const handleVerifyMfa = async (e) => {
    e?.preventDefault?.();
    if (!mfaSetup?.factorId || verifyingMfa) return;
    const cleanCode = mfaCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      toast.error('Enter 6-digit code', 'Enter the 6-digit code from your authenticator app.');
      return;
    }
    setVerifyingMfa(true);
    try {
      const { data: challengeData, error: challengeErr } = await supabase.auth.mfa.challenge({
        factorId: mfaSetup.factorId,
      });
      if (challengeErr) throw challengeErr;

      const { error: verifyErr } = await supabase.auth.mfa.verify({
        factorId: mfaSetup.factorId,
        challengeId: challengeData.id,
        code: cleanCode,
      });
      if (verifyErr) throw verifyErr;

      setMfaSetup(null);
      setMfaCode('');
      await loadMfaFactors();
      toast.success('2FA Enabled! 🔒', 'Your account is now protected with two-factor authentication.');
    } catch (err) {
      toast.error('Verification failed', err?.message || 'Invalid code — please try again.');
    } finally {
      setVerifyingMfa(false);
    }
  };

  const handleRemoveMfa = async (factorId) => {
    if (!factorId || removingFactorId) return;
    setRemovingFactorId(factorId);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      if (error) throw error;
      setMfaFactors((prev) => prev.filter((f) => f.id !== factorId));
      toast.info('2FA Removed', 'Two-factor authentication has been turned off.');
    } catch (err) {
      toast.error('Could not remove 2FA', err?.message || 'Please sign in again and retry.');
    } finally {
      setRemovingFactorId(null);
    }
  };

  const handleExportData = async () => {
    if (!user?.id || isExporting) return;
    setIsExporting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Please sign in again.');
      const exportPayload = await exportMyDataAction(session.access_token);
      const safeName = (user.name || 'member').replace(/[^a-z0-9_-]+/gi, '_');
      const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
      const blobUrl = URL.createObjectURL(blob);
      const downloadAnchorNode = document.createElement('a');
      downloadAnchorNode.setAttribute('href', blobUrl);
      downloadAnchorNode.setAttribute('download', `more_community_data_${safeName}.json`);
      document.body.appendChild(downloadAnchorNode);
      downloadAnchorNode.click();
      downloadAnchorNode.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);

      toast.success('Full data archive exported');
    } catch (err) {
      toast.error('Export failed', err?.message || 'Could not prepare your data export.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!accountEmail || isSendingReset) return;
    setIsSendingReset(true);
    try {
      const redirectTo = `${window.location.origin}/update-password`;
      const { error } = await supabase.auth.resetPasswordForEmail(accountEmail, { redirectTo });
      if (error) throw error;
      toast.success('Reset email sent', `Check ${accountEmail} for your password reset link.`);
    } catch (err) {
      toast.error('Could not send reset email', err.message || 'Please try again.');
    } finally {
      setIsSendingReset(false);
    }
  };

  const handleSignOutAllDevices = async () => {
    if (isSigningOutAll) return;
    setIsSigningOutAll(true);
    try {
      await supabase.auth.signOut({ scope: 'global' });
      await signOut();
      toast.success('Signed out everywhere', 'All active sessions on other devices have been revoked.');
      navigate.push('/login');
    } catch (err) {
      toast.error('Could not sign out all devices', err?.message || 'Please try again.');
    } finally {
      setIsSigningOutAll(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!user?.id || isDeleting) return;
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      toast.error('Confirmation required', 'Please type DELETE to confirm permanent account removal.');
      return;
    }
    setIsDeleting(true);
    try {
      toast.info('Deleting account...', 'Removing your data');
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      const res = await deleteUserAction(user.id, token);
      if (res?.error) throw new Error(res.error);
      await signOut();
      toast.success('Account deleted', 'Your account and data have been permanently removed.');
      navigate.push('/login');
    } catch (err) {
      console.error('Account deletion error:', err);
      toast.error(
        'Deletion failed',
        err.message || 'Could not delete account. Please try again.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const ToggleOption = ({ selected, title, description, onClick }) => (
    <div
      role="radio"
      aria-checked={selected}
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick?.();
        }
      }}
      className="interactive-press"
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '12px',
        padding: '15px 16px',
        background: selected ? 'var(--brand-accent-soft)' : 'var(--surface-card)',
        border: selected
          ? '1px solid var(--brand-accent)'
          : '1px solid var(--hairline-border)',
        borderRadius: '14px',
        cursor: 'pointer',
      }}
    >
      <div
        style={{
          width: '22px',
          height: '22px',
          borderRadius: '50%',
          border: selected ? '2px solid var(--brand-accent)' : '2px solid var(--hairline-border-strong)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: '2px',
          background: selected ? 'var(--brand-accent)' : 'var(--surface-elevated)',
          flexShrink: 0,
        }}
      >
        {selected && <Check size={13} color="#FFFFFF" strokeWidth={3} />}
      </div>
      <div>
        <div style={{ fontWeight: 700, color: 'var(--ink-primary)', fontSize: '0.92rem', marginBottom: '3px' }}>
          {title}
        </div>
        <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', lineHeight: 1.45 }}>
          {description}
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="view-settings"
      style={{
        minHeight: '100dvh',
        background: 'var(--surface-canvas)',
        paddingBottom: '100px',
      }}
    >
      <AppHeader title="Privacy & Security" showBack={true} />

      <div
        style={{
          width: '100%',
          maxWidth: '720px',
          margin: '0 auto',
          padding: '20px 20px 0',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          gap: '26px',
        }}
      >
        {isLoading ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }} aria-label="Loading security settings">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="skeleton-shimmer"
                style={{
                  height: idx === 1 ? '180px' : '120px',
                  borderRadius: '16px',
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border)',
                }}
              />
            ))}
          </div>
        ) : !user?.id ? (
          <div
            style={{
              padding: '32px 24px',
              textAlign: 'center',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '18px',
            }}
          >
            <h2 style={{ fontFamily: 'var(--font-heading)', color: 'var(--ink-primary)', margin: '0 0 8px' }}>
              Sign in required
            </h2>
            <p style={{ color: 'var(--ink-secondary)', fontSize: '0.88rem', margin: '0 0 18px' }}>
              Sign in to adjust your privacy controls, 2FA, blocked accounts, or export your data.
            </p>
            <button
              onClick={() => navigate.push('/login?redirect=/settings/security')}
              className="btn btn-primary interactive-press"
              style={{ borderRadius: '999px', padding: '10px 22px', color: '#FFFFFF', fontWeight: 700 }}
            >
              Sign In
            </button>
          </div>
        ) : (
          <>
            {/* Profile Visibility */}
            <section>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <Eye size={18} color="#2563EB" />
                <h2
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: '1.08rem',
                    fontWeight: 700,
                    color: 'var(--ink-primary)',
                    margin: 0,
                  }}
                >
                  Profile Visibility
                </h2>
              </div>
              <div role="radiogroup" aria-label="Profile Visibility" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <ToggleOption
                  selected={visibility === 'public'}
                  onClick={() => handleSavePrivacy('visibility', 'public')}
                  title="Public"
                  description="Anyone on More Community can view your profile and see your interests."
                />
                <ToggleOption
                  selected={visibility === 'members_only'}
                  onClick={() => handleSavePrivacy('visibility', 'members_only')}
                  title="Members Only"
                  description="Only people in communities you have joined can view your full profile."
                />
                <ToggleOption
                  selected={visibility === 'private'}
                  onClick={() => handleSavePrivacy('visibility', 'private')}
                  title="Private / Hidden"
                  description="Hide your profile from member directories, leaderboards, and public attendee lists."
                />
              </div>
            </section>

            {/* Direct Messages */}
            <section>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <MessageCircle size={18} color="#7C3AED" />
                <h2
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: '1.08rem',
                    fontWeight: 700,
                    color: 'var(--ink-primary)',
                    margin: 0,
                  }}
                >
                  Direct Messages
                </h2>
              </div>
              <div role="radiogroup" aria-label="Direct Messages" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <ToggleOption
                  selected={dmLimit === 'everyone'}
                  onClick={() => handleSavePrivacy('dmLimit', 'everyone')}
                  title="Everyone"
                  description="Anyone on the platform can send you a direct message."
                />
                <ToggleOption
                  selected={dmLimit === 'communities'}
                  onClick={() => handleSavePrivacy('dmLimit', 'communities')}
                  title="Shared Communities Only"
                  description="Only people who share an active community with you can message you."
                />
                <ToggleOption
                  selected={dmLimit === 'nobody'}
                  onClick={() => handleSavePrivacy('dmLimit', 'nobody')}
                  title="Nobody"
                  description="Disable direct messaging entirely."
                />
              </div>
            </section>

            {/* Online Activity */}
            <section>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <Eye size={18} color="#15803D" />
                <h2
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: '1.08rem',
                    fontWeight: 700,
                    color: 'var(--ink-primary)',
                    margin: 0,
                  }}
                >
                  Online &amp; Meetup Activity
                </h2>
              </div>
              <div
                style={{
                  background: 'var(--surface-card)',
                  padding: '16px 18px',
                  borderRadius: '14px',
                  border: '1px solid var(--hairline-border)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '14px',
                }}
              >
                <div>
                  <h3 style={{ margin: '0 0 3px 0', fontSize: '0.94rem', color: 'var(--ink-primary)' }}>
                    Show Activity &amp; Attendance Highlights
                  </h3>
                  <div style={{ color: 'var(--ink-secondary)', fontSize: '0.82rem' }}>
                    Allow fellow members to see your meetup activity on leaderboards and post-event recaps.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showActivity}
                  aria-label="Toggle activity status"
                  onClick={() => handleSavePrivacy('activity', !showActivity)}
                  style={{
                    width: '48px',
                    height: '26px',
                    borderRadius: '999px',
                    border: showActivity ? 'none' : '1px solid var(--hairline-border-strong)',
                    cursor: 'pointer',
                    position: 'relative',
                    background: showActivity ? 'var(--brand-accent)' : 'var(--surface-elevated)',
                    flexShrink: 0,
                  }}
                >
                  <span
                    style={{
                      width: '20px',
                      height: '20px',
                      borderRadius: '50%',
                      background: '#FFFFFF',
                      boxShadow: '0 1px 3px rgba(0, 0, 0, 0.25)',
                      position: 'absolute',
                      top: showActivity ? '3px' : '2px',
                      left: showActivity ? '25px' : '2px',
                      transition: 'left 0.2s',
                    }}
                  />
                </button>
              </div>
            </section>

            {/* Two-Factor Authentication (2FA) */}
            <section>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <Smartphone size={18} color="#0D9488" />
                <h2
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: '1.08rem',
                    fontWeight: 700,
                    color: 'var(--ink-primary)',
                    margin: 0,
                  }}
                >
                  Two-Factor Authentication (2FA)
                </h2>
              </div>
              <div
                style={{
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border)',
                  borderRadius: '14px',
                  padding: '16px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--ink-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <ShieldCheck size={16} color={mfaFactors.length > 0 ? '#15803D' : 'var(--ink-muted)'} />
                      {loadingMfa
                        ? 'Checking 2FA status...'
                        : mfaFactors.length > 0
                          ? 'Authenticator App Active'
                          : 'Authenticator App Not Set Up'}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--ink-secondary)', marginTop: '3px', lineHeight: 1.45 }}>
                      Add an extra layer of sign-in protection using Google Authenticator, Apple Passwords, or 1Password.
                    </div>
                  </div>
                  {!mfaSetup && mfaFactors.length === 0 && (
                    <button
                      type="button"
                      onClick={handleStartMfaSetup}
                      disabled={enrollingMfa || loadingMfa}
                      className="btn btn-primary interactive-press"
                      style={{ borderRadius: '99px', padding: '8px 16px', fontSize: '0.82rem', fontWeight: 700, color: '#FFFFFF' }}
                    >
                      {enrollingMfa ? 'Preparing...' : 'Set Up 2FA'}
                    </button>
                  )}
                </div>

                {mfaFactors.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {mfaFactors.map((factor) => (
                      <div
                        key={factor.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px',
                          padding: '10px 12px',
                          borderRadius: '10px',
                          background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border)',
                        }}
                      >
                        <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-primary)' }}>
                          {factor.friendly_name || 'Authenticator App'} · <span style={{ color: '#15803D' }}>Verified</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveMfa(factor.id)}
                          disabled={removingFactorId === factor.id}
                          className="btn btn-outline interactive-press"
                          style={{ padding: '5px 12px', borderRadius: '99px', fontSize: '0.76rem', fontWeight: 600 }}
                        >
                          {removingFactorId === factor.id ? 'Removing...' : 'Disable'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {mfaSetup && (
                  <form
                    onSubmit={handleVerifyMfa}
                    style={{
                      padding: '14px',
                      borderRadius: '12px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border-strong)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '12px',
                    }}
                  >
                    <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                      1. Scan this QR code in your authenticator app
                    </div>
                    {mfaSetup.qrCode && (
                      <div style={{ background: '#FFFFFF', padding: '10px', borderRadius: '12px', width: 'fit-content' }}>
                        <img
                          src={mfaSetup.qrCode}
                          alt="Authenticator QR Code"
                          style={{ width: '164px', height: '164px', display: 'block' }}
                        />
                      </div>
                    )}
                    {mfaSetup.secret && (
                      <div style={{ fontSize: '0.76rem', color: 'var(--ink-secondary)' }}>
                        Or enter this key manually:{' '}
                        <code style={{ fontWeight: 700, color: 'var(--ink-primary)', background: 'var(--surface-card)', padding: '2px 6px', borderRadius: '6px', wordBreak: 'break-all' }}>
                          {mfaSetup.secret}
                        </code>
                      </div>
                    )}
                    <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                      2. Enter the 6-digit code to activate
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={8}
                        value={mfaCode}
                        onChange={(e) => setMfaCode(e.target.value)}
                        placeholder="123456"
                        style={{
                          flex: '1 1 160px',
                          padding: '10px 12px',
                          borderRadius: '10px',
                          border: '1px solid var(--hairline-border-strong)',
                          background: 'var(--surface-card)',
                          color: 'var(--ink-primary)',
                          fontSize: '0.96rem',
                          letterSpacing: '0.15em',
                          fontWeight: 700,
                        }}
                      />
                      <button
                        type="submit"
                        disabled={verifyingMfa}
                        className="btn btn-primary interactive-press"
                        style={{ borderRadius: '10px', padding: '10px 16px', fontSize: '0.84rem', fontWeight: 700, color: '#FFFFFF' }}
                      >
                        {verifyingMfa ? 'Verifying...' : 'Verify & Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { setMfaSetup(null); setMfaCode(''); }}
                        className="btn btn-outline interactive-press"
                        style={{ borderRadius: '10px', padding: '10px 14px', fontSize: '0.84rem', fontWeight: 600 }}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </section>

            {/* Blocked Accounts */}
            <section>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <UserX size={18} color="#DC2626" />
                <h2
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: '1.08rem',
                    fontWeight: 700,
                    color: 'var(--ink-primary)',
                    margin: 0,
                  }}
                >
                  Blocked Accounts {blockedUsers.length > 0 ? `(${blockedUsers.length})` : ''}
                </h2>
              </div>
              <div
                style={{
                  background: 'var(--surface-card)',
                  border: '1px solid var(--hairline-border)',
                  borderRadius: '14px',
                  padding: '16px 18px',
                }}
              >
                {loadingBlocks ? (
                  <div style={{ fontSize: '0.84rem', color: 'var(--ink-muted)' }}>Loading blocked accounts...</div>
                ) : blockedUsers.length === 0 ? (
                  <div style={{ fontSize: '0.84rem', color: 'var(--ink-secondary)', lineHeight: 1.5 }}>
                    You haven&apos;t blocked anyone. Blocked accounts cannot send you direct messages or appear in your chat conversations.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {blockedUsers.map((bu) => (
                      <div
                        key={bu.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '12px',
                          padding: '10px 12px',
                          borderRadius: '12px',
                          background: 'var(--surface-elevated)',
                          border: '1px solid var(--hairline-border)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                          <img
                            src={resolveUserAvatar(bu)}
                            alt={bu.name}
                            style={{ width: '34px', height: '34px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                          />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ink-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {bu.name}
                            </div>
                            {bu.blockedAt && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>
                                Blocked {new Date(bu.blockedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                              </div>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleUnblockUser(bu)}
                          disabled={unblockingId === bu.id}
                          className="btn btn-outline interactive-press"
                          style={{ padding: '6px 14px', borderRadius: '99px', fontSize: '0.78rem', fontWeight: 700, flexShrink: 0 }}
                        >
                          {unblockingId === bu.id ? 'Unblocking...' : 'Unblock'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Data & Account */}
            <section>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                <Shield size={18} color="#D97706" />
                <h2
                  style={{
                    fontFamily: 'var(--font-heading)',
                    fontSize: '1.08rem',
                    fontWeight: 700,
                    color: 'var(--ink-primary)',
                    margin: 0,
                  }}
                >
                  Data &amp; Account
                </h2>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {accountEmail && (
                  <>
                    <button
                      type="button"
                      onClick={handleSendPasswordReset}
                      disabled={isSendingReset}
                      className="interactive-press"
                      style={{
                        padding: '14px 16px',
                        borderRadius: '14px',
                        background: 'var(--surface-card)',
                        border: '1px solid var(--hairline-border-strong)',
                        color: 'var(--ink-primary)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        cursor: isSendingReset ? 'wait' : 'pointer',
                        fontWeight: 600,
                        fontSize: '0.9rem',
                      }}
                    >
                      <KeyRound size={18} color="var(--brand-accent)" />
                      <span>{isSendingReset ? 'Sending Reset Link...' : 'Change Password (Email Reset Link)'}</span>
                    </button>
                    <p style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', margin: '0 0 8px 4px' }}>
                      We’ll email a secure password reset link to {accountEmail}.
                    </p>
                  </>
                )}

                <button
                  type="button"
                  onClick={handleSignOutAllDevices}
                  disabled={isSigningOutAll}
                  className="interactive-press"
                  style={{
                    padding: '14px 16px',
                    borderRadius: '14px',
                    background: 'var(--surface-card)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    cursor: isSigningOutAll ? 'wait' : 'pointer',
                    fontWeight: 600,
                    fontSize: '0.9rem',
                  }}
                >
                  <LogOut size={18} color="var(--brand-accent)" />
                  <span>{isSigningOutAll ? 'Signing Out Everywhere...' : 'Sign Out of All Devices'}</span>
                </button>
                <p style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', margin: '0 0 8px 4px' }}>
                  Immediately revoke active sessions on all phones, tablets, and browsers.
                </p>

                <button
                  type="button"
                  onClick={handleExportData}
                  disabled={isExporting}
                  className="interactive-press"
                  style={{
                    padding: '14px 16px',
                    borderRadius: '14px',
                    background: 'var(--surface-card)',
                    border: '1px solid var(--hairline-border-strong)',
                    color: 'var(--ink-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                    cursor: isExporting ? 'wait' : 'pointer',
                    fontWeight: 600,
                    fontSize: '0.9rem',
                  }}
                >
                  <Download size={18} color="var(--brand-accent)" />
                  <span>{isExporting ? 'Preparing Full Archive...' : 'Export My Data (JSON Archive)'}</span>
                </button>
                <p style={{ fontSize: '0.76rem', color: 'var(--ink-muted)', margin: '0 0 8px 4px' }}>
                  Download a complete copy of your profile, memberships, RSVPs, posts, messages, and settings.
                </p>

                {!showDeleteConfirm ? (
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="interactive-press"
                    style={{
                      padding: '14px 16px',
                      background: 'rgba(220, 38, 38, 0.1)',
                      border: '1px solid rgba(220, 38, 38, 0.28)',
                      borderRadius: '14px',
                      color: '#DC2626',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      cursor: 'pointer',
                      fontWeight: 700,
                      fontSize: '0.9rem',
                    }}
                  >
                    <Trash2 size={18} />
                    <span>Delete Account Permanently</span>
                  </button>
                ) : (
                  <div
                    style={{
                      padding: '16px',
                      background: 'rgba(220, 38, 38, 0.08)',
                      border: '1px solid rgba(220, 38, 38, 0.35)',
                      borderRadius: '14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#DC2626' }}>
                      Confirm Permanent Account Deletion
                    </div>
                    <p style={{ fontSize: '0.78rem', color: 'var(--ink-secondary)', margin: 0, lineHeight: 1.45 }}>
                      All your posts, memberships, RSVPs, and profile data will be permanently erased. Type <strong>DELETE</strong> below to confirm.
                    </p>
                    <input
                      type="text"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder="Type DELETE to confirm"
                      style={{
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1px solid rgba(220, 38, 38, 0.35)',
                        background: 'var(--surface-card)',
                        color: 'var(--ink-primary)',
                        fontSize: '0.88rem',
                      }}
                    />
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setShowDeleteConfirm(false);
                          setDeleteConfirmText('');
                        }}
                        className="interactive-press"
                        style={{
                          flex: 1,
                          padding: '10px',
                          borderRadius: '10px',
                          background: 'var(--surface-card)',
                          border: '1px solid var(--hairline-border-strong)',
                          color: 'var(--ink-primary)',
                          fontWeight: 600,
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleDeleteAccount}
                        disabled={isDeleting || deleteConfirmText.trim().toUpperCase() !== 'DELETE'}
                        className="interactive-press"
                        style={{
                          flex: 1,
                          padding: '10px',
                          borderRadius: '10px',
                          background: '#DC2626',
                          border: 'none',
                          color: '#FFFFFF',
                          fontWeight: 700,
                          fontSize: '0.84rem',
                          cursor: isDeleting || deleteConfirmText.trim().toUpperCase() !== 'DELETE' ? 'not-allowed' : 'pointer',
                          opacity: isDeleting || deleteConfirmText.trim().toUpperCase() !== 'DELETE' ? 0.5 : 1,
                        }}
                      >
                        {isDeleting ? 'Deleting...' : 'Permanently Delete'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
