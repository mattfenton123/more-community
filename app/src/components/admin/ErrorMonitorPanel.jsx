"use client";
import React, { useState, useEffect, useCallback } from 'react';
import {
  Pulse as Activity,
  Warning as AlertTriangle,
  CheckCircle as CheckCircle2,
  ArrowsClockwise as RefreshCw,
  Check,
  Checks,
  CaretDown,
  CaretUp,
  RocketLaunch,
  GitPullRequest,
  ArrowSquareOut,
  Wrench,
  X,
} from '@phosphor-icons/react';
import { supabase } from '../../lib/supabaseClient';
import InfoExplainer from '../InfoExplainer';
import {
  getErrorLogsAction,
  resolveErrorLogAction,
  resolveAllErrorLogsAction,
  requestErrorFixPrAction,
} from '../../lib/actions';

export default function ErrorMonitorPanel({ toast }) {
  const [health, setHealth] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showResolved, setShowResolved] = useState(false);
  const [resolvingId, setResolvingId] = useState(null);
  const [resolvingAll, setResolvingAll] = useState(false);
  const [expandedStackId, setExpandedStackId] = useState(null);

  // Mobile-friendly Smart Auto-Ship composer state
  const [fixComposerId, setFixComposerId] = useState(null);
  const [fixNote, setFixNote] = useState('');
  const [fixAutoMerge, setFixAutoMerge] = useState(true);
  const [dispatchingId, setDispatchingId] = useState(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [healthRes, sessionRes] = await Promise.all([
        fetch('/api/health', { cache: 'no-store' }).then((r) => r.json()).catch(() => null),
        supabase.auth.getSession(),
      ]);
      setHealth(healthRes);

      const token = sessionRes?.data?.session?.access_token;
      if (token) {
        const res = await getErrorLogsAction(token);
        setLogs(res?.logs || []);
      }
    } catch (err) {
      toast?.error?.('Could not load error logs', err?.message || 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleResolve = async (id) => {
    if (!id || resolvingId) return;
    setResolvingId(id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Please sign in again.');
      const res = await resolveErrorLogAction(id, session.access_token);
      setLogs(res?.logs || []);
      toast?.success?.('Error marked resolved');
    } catch (err) {
      toast?.error?.('Update failed', err?.message || 'Please try again.');
    } finally {
      setResolvingId(null);
    }
  };

  const handleResolveAll = async () => {
    if (resolvingAll || openLogs.length === 0) return;
    setResolvingAll(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Please sign in again.');
      const res = await resolveAllErrorLogsAction(session.access_token);
      setLogs(res?.logs || []);
      toast?.success?.('All open errors resolved', 'Future regressions will auto-alert you by email & notification.');
    } catch (err) {
      toast?.error?.('Could not resolve all', err?.message || 'Please try again.');
    } finally {
      setResolvingAll(false);
    }
  };

  const openFixComposer = (item) => {
    if (fixComposerId === item.id) {
      setFixComposerId(null);
      setFixNote('');
      return;
    }
    setFixComposerId(item.id);
    setFixNote('');
    setFixAutoMerge(true);
  };

  const handleDispatchFix = async (item, { forceRetry = false } = {}) => {
    if (!item?.id || dispatchingId) return;
    setDispatchingId(item.id);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) throw new Error('Please sign in again.');
      const res = await requestErrorFixPrAction(item.id, fixNote, session.access_token, {
        autoMerge: fixAutoMerge,
        forceRetry,
      });
      if (!res?.ok) {
        toast?.error?.('Could not start auto-fix', res?.error || 'Please check configuration.');
        return;
      }
      if (Array.isArray(res.logs)) setLogs(res.logs);
      setFixComposerId(null);
      setFixNote('');
      toast?.success?.(
        res.alreadyRunning
          ? 'Auto-fix already running'
          : res.alreadyOpened
          ? 'Draft PR already open'
          : fixAutoMerge
          ? 'Smart Auto-Ship started'
          : 'Draft Fix PR started',
        res.message
      );
    } catch (err) {
      toast?.error?.('Auto-fix trigger failed', err?.message || 'Please try again.');
    } finally {
      setDispatchingId(null);
    }
  };

  const openLogs = logs.filter((l) => !l.resolved);
  const visibleLogs = showResolved ? logs : openLogs;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Activity size={14} color="var(--brand-accent)" /> Live Production Health &amp; Error Monitor
          </span>
          <InfoExplainer explainerKey="admin_error_monitor" size={14} label="What's this?" />
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {openLogs.length > 1 && (
            <button
              type="button"
              onClick={handleResolveAll}
              disabled={resolvingAll}
              className="interactive-press"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '5px 10px',
                borderRadius: '999px',
                border: '1px solid rgba(22, 163, 74, 0.35)',
                background: 'rgba(22, 163, 74, 0.1)',
                color: '#16a34a',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Checks size={13} /> {resolvingAll ? 'Resolving...' : `Resolve All (${openLogs.length})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowResolved((v) => !v)}
            className="interactive-press"
            style={{
              padding: '5px 10px',
              borderRadius: '999px',
              border: '1px solid var(--hairline-border-strong)',
              background: 'var(--surface-card)',
              color: 'var(--ink-secondary)',
              fontSize: '0.72rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {showResolved ? `Hide Resolved (${logs.length - openLogs.length})` : `Show All (${logs.length})`}
          </button>
          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="interactive-press"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '5px 10px',
              borderRadius: '999px',
              border: '1px solid var(--hairline-border-strong)',
              background: 'var(--surface-card)',
              color: 'var(--ink-primary)',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={12} /> Refresh
          </button>
        </div>
      </div>

      {/* Live /api/health status bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          padding: '12px 16px',
          borderRadius: '14px',
          background: 'var(--surface-card)',
          border: '1px solid var(--hairline-border)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {health?.status === 'ok' ? (
            <CheckCircle2 size={18} color="#16a34a" />
          ) : (
            <AlertTriangle size={18} color="#f59e0b" />
          )}
          <div>
            <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
              {health ? (health.status === 'ok' ? 'All Core Systems Operational' : 'Degraded Connectivity') : 'Checking /api/health...'}
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)' }}>
              {health
                ? `Database response: ${health.dbLatencyMs}ms · Open issues: ${openLogs.length} · Smart Auto-Ship ready`
                : 'Checking database connection...'}
            </div>
          </div>
        </div>
        <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '4px 10px', borderRadius: '999px', background: 'var(--surface-elevated)', color: 'var(--ink-secondary)', border: '1px solid var(--hairline-border)' }}>
          Live Status Check
        </span>
      </div>

      {/* Error log list */}
      <div
        style={{
          background: 'var(--surface-card)',
          border: '1px solid var(--hairline-border)',
          borderRadius: '14px',
          overflow: 'hidden',
        }}
      >
        {loading && logs.length === 0 ? (
          <div style={{ padding: '20px', textAlign: 'center', fontSize: '0.82rem', color: 'var(--ink-muted)' }}>
            Loading production error logs...
          </div>
        ) : visibleLogs.length === 0 ? (
          <div style={{ padding: '22px', textAlign: 'center', fontSize: '0.84rem', color: 'var(--ink-secondary)' }}>
            Zero unresolved production errors logged.
          </div>
        ) : (
          visibleLogs.slice(0, 25).map((item, idx) => {
            const count = Number(item?.meta?.count || 1);
            const isExpanded = expandedStackId === item.id;
            const autoFix = item?.meta?.auto_fix && typeof item.meta.auto_fix === 'object' ? item.meta.auto_fix : null;
            const isFixRunning = autoFix?.status === 'queued' || autoFix?.status === 'running';
            const isComposerOpen = fixComposerId === item.id;
            const canTriggerFix = !item.resolved && !isFixRunning && autoFix?.status !== 'pr_opened';

            return (
              <div
                key={item.id}
                style={{
                  padding: '12px 16px',
                  borderBottom: idx < Math.min(visibleLogs.length, 25) - 1 ? '1px solid var(--hairline-border)' : 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  opacity: item.resolved ? 0.72 : 1,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
                      <span
                        style={{
                          fontSize: '0.66rem',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          padding: '2px 7px',
                          borderRadius: '999px',
                          background: item.severity === 'fatal' ? 'rgba(220,38,38,0.16)' : 'rgba(245,158,11,0.16)',
                          color: item.severity === 'fatal' ? '#ef4444' : '#d97706',
                        }}
                      >
                        {item.source}
                      </span>
                      {count > 1 && (
                        <span
                          title={`Grouped ${count} identical occurrences`}
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: 'rgba(235, 87, 56, 0.16)',
                            color: 'var(--brand-accent)',
                          }}
                        >
                          ×{count}
                        </span>
                      )}
                      {item.route && (
                        <code style={{ fontSize: '0.72rem', color: 'var(--ink-muted)' }}>{item.route}</code>
                      )}
                      <span style={{ fontSize: '0.7rem', color: 'var(--ink-muted)' }}>
                        {new Date(item.created_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--ink-primary)', wordBreak: 'break-word' }}>
                      {item.message}
                    </div>
                    {item.stack && (
                      <button
                        type="button"
                        onClick={() => setExpandedStackId(isExpanded ? null : item.id)}
                        style={{
                          marginTop: '4px',
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          color: 'var(--ink-muted)',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                        }}
                      >
                        {isExpanded ? <CaretUp size={12} /> : <CaretDown size={12} />}
                        {isExpanded ? 'Hide stack trace' : 'Show stack trace'}
                      </button>
                    )}
                  </div>

                  {/* Mobile-friendly action buttons */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', flexShrink: 0 }}>
                    {canTriggerFix && (
                      <button
                        type="button"
                        onClick={() => openFixComposer(item)}
                        disabled={dispatchingId === item.id}
                        className="interactive-press"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '6px 11px',
                          borderRadius: '999px',
                          border: '1px solid rgba(235, 87, 56, 0.45)',
                          background: isComposerOpen ? 'var(--brand-accent)' : 'rgba(235, 87, 56, 0.14)',
                          color: isComposerOpen ? '#ffffff' : 'var(--brand-accent)',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <RocketLaunch size={12} weight="bold" />
                        {autoFix?.status === 'failed' || autoFix?.status === 'no_fix_needed' ? 'Retry Fix' : 'Fix & Ship'}
                      </button>
                    )}
                    {!item.resolved && (
                      <button
                        type="button"
                        onClick={() => handleResolve(item.id)}
                        disabled={resolvingId === item.id}
                        className="interactive-press"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '6px 10px',
                          borderRadius: '999px',
                          border: '1px solid rgba(22, 163, 74, 0.35)',
                          background: 'rgba(22, 163, 74, 0.1)',
                          color: '#16a34a',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <Check size={12} /> {resolvingId === item.id ? 'Saving...' : 'Resolve'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Live Auto-Fix lifecycle status strip */}
                {autoFix && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background:
                        autoFix.status === 'merged'
                          ? 'rgba(16, 185, 129, 0.1)'
                          : autoFix.status === 'pr_opened'
                          ? 'rgba(245, 158, 11, 0.1)'
                          : autoFix.status === 'failed'
                          ? 'rgba(239, 68, 68, 0.1)'
                          : 'var(--surface-elevated)',
                      border:
                        autoFix.status === 'merged'
                          ? '1px solid rgba(16, 185, 129, 0.3)'
                          : autoFix.status === 'pr_opened'
                          ? '1px solid rgba(245, 158, 11, 0.35)'
                          : autoFix.status === 'failed'
                          ? '1px solid rgba(239, 68, 68, 0.3)'
                          : '1px solid var(--hairline-border)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      fontSize: '0.76rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontWeight: 700,
                          color:
                            autoFix.status === 'merged'
                              ? '#10b981'
                              : autoFix.status === 'pr_opened'
                              ? '#f59e0b'
                              : autoFix.status === 'failed'
                              ? '#ef4444'
                              : 'var(--ink-primary)',
                        }}
                      >
                        {autoFix.status === 'merged' ? (
                          <RocketLaunch size={13} weight="fill" />
                        ) : autoFix.status === 'pr_opened' ? (
                          <GitPullRequest size={13} weight="bold" />
                        ) : (
                          <Wrench size={13} />
                        )}
                        {autoFix.status === 'queued' && 'Auto-Fix queued in GitHub Actions...'}
                        {autoFix.status === 'running' && 'Auto-Fix running (diagnosing + verifying build & E2E)...'}
                        {autoFix.status === 'merged' && `Shipped Live · PR${autoFix.pr_number ? ` #${autoFix.pr_number}` : ''} merged`}
                        {autoFix.status === 'pr_opened' && `Draft PR${autoFix.pr_number ? ` #${autoFix.pr_number}` : ''} held for review`}
                        {autoFix.status === 'no_fix_needed' && 'Triaged · No code change needed'}
                        {autoFix.status === 'failed' && 'Auto-Fix stopped — needs manual review'}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {autoFix.pr_url && (
                          <a
                            href={autoFix.pr_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '3px 9px',
                              borderRadius: '999px',
                              background: 'var(--brand-accent)',
                              color: '#ffffff',
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              textDecoration: 'none',
                            }}
                          >
                            {autoFix.status === 'merged' ? 'View Diff / Revert' : 'Review & Merge PR'} <ArrowSquareOut size={11} />
                          </a>
                        )}
                        {(autoFix.run_url || autoFix.actions_url) && (
                          <a
                            href={autoFix.run_url || autoFix.actions_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              color: 'var(--ink-secondary)',
                              fontSize: '0.7rem',
                              fontWeight: 600,
                              textDecoration: 'underline',
                            }}
                          >
                            Run Log <ArrowSquareOut size={11} />
                          </a>
                        )}
                      </div>
                    </div>
                    {autoFix.hold_reason && autoFix.status === 'pr_opened' && (
                      <div style={{ fontSize: '0.73rem', color: '#f59e0b', fontWeight: 600 }}>
                        Why held: {autoFix.hold_reason}
                      </div>
                    )}
                    {autoFix.summary && (
                      <div style={{ fontSize: '0.74rem', color: 'var(--ink-secondary)', lineHeight: 1.45, whiteSpace: 'pre-wrap' }}>
                        {autoFix.summary}
                      </div>
                    )}
                  </div>
                )}

                {/* Inline thumb-friendly trigger panel */}
                {isComposerOpen && (
                  <div
                    style={{
                      padding: '12px',
                      borderRadius: '12px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid rgba(235, 87, 56, 0.35)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--ink-primary)' }}>
                        Run Cloud Auto-Fix
                      </span>
                      <button
                        type="button"
                        aria-label="Close auto-fix panel"
                        onClick={() => setFixComposerId(null)}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--ink-muted)',
                          cursor: 'pointer',
                          padding: '2px',
                          display: 'inline-flex',
                        }}
                      >
                        <X size={14} />
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setFixAutoMerge(true)}
                        style={{
                          flex: '1 1 140px',
                          padding: '8px 10px',
                          borderRadius: '10px',
                          border: fixAutoMerge ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                          background: fixAutoMerge ? 'rgba(235, 87, 56, 0.14)' : 'var(--surface-card)',
                          color: fixAutoMerge ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        Smart Auto-Ship
                        <span style={{ display: 'block', fontSize: '0.67rem', fontWeight: 500, color: 'var(--ink-muted)', marginTop: '2px' }}>
                          Auto-merges if ≤3 safe files pass lint, build &amp; E2E; holds Stripe/auth as Draft PR
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFixAutoMerge(false)}
                        style={{
                          flex: '1 1 140px',
                          padding: '8px 10px',
                          borderRadius: '10px',
                          border: !fixAutoMerge ? '1px solid var(--brand-accent)' : '1px solid var(--hairline-border-strong)',
                          background: !fixAutoMerge ? 'rgba(235, 87, 56, 0.14)' : 'var(--surface-card)',
                          color: !fixAutoMerge ? 'var(--brand-accent)' : 'var(--ink-secondary)',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        Draft PR Only
                        <span style={{ display: 'block', fontSize: '0.67rem', fontWeight: 500, color: 'var(--ink-muted)', marginTop: '2px' }}>
                          Always hold for your review &amp; Preview test before merging
                        </span>
                      </button>
                    </div>

                    <div>
                      <label
                        htmlFor={`autofix-note-${item.id}`}
                        style={{ display: 'block', fontSize: '0.7rem', fontWeight: 600, color: 'var(--ink-muted)', marginBottom: '4px' }}
                      >
                        Optional context hint (e.g. what you tapped before this happened)
                      </label>
                      <input
                        id={`autofix-note-${item.id}`}
                        name="autofixNote"
                        type="text"
                        value={fixNote}
                        onChange={(e) => setFixNote(e.target.value)}
                        maxLength={400}
                        placeholder="Optional — leave blank to let the agent inspect the stack trace"
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          padding: '8px 10px',
                          borderRadius: '8px',
                          border: '1px solid var(--hairline-border-strong)',
                          background: 'var(--surface-card)',
                          color: 'var(--ink-primary)',
                          fontSize: '0.78rem',
                        }}
                      />
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setFixComposerId(null)}
                        disabled={dispatchingId === item.id}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '999px',
                          border: '1px solid var(--hairline-border-strong)',
                          background: 'var(--surface-card)',
                          color: 'var(--ink-secondary)',
                          fontSize: '0.74rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleDispatchFix(item, {
                            forceRetry: autoFix?.status === 'failed' || autoFix?.status === 'no_fix_needed',
                          })
                        }
                        disabled={dispatchingId === item.id}
                        className="interactive-press"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '7px 14px',
                          borderRadius: '999px',
                          border: 'none',
                          background: 'var(--brand-accent)',
                          color: '#ffffff',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <RocketLaunch size={13} weight="bold" />
                        {dispatchingId === item.id
                          ? 'Starting...'
                          : fixAutoMerge
                          ? 'Start Smart Auto-Ship'
                          : 'Create Draft Fix PR'}
                      </button>
                    </div>
                  </div>
                )}

                {isExpanded && item.stack && (
                  <pre
                    style={{
                      margin: 0,
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--hairline-border)',
                      fontSize: '0.7rem',
                      color: 'var(--ink-secondary)',
                      overflowX: 'auto',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                    }}
                  >
                    {item.stack}
                  </pre>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
