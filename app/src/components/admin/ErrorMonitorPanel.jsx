"use client";
import React, { useState, useEffect, useCallback } from 'react';
import { Pulse as Activity, Warning as AlertTriangle, CheckCircle as CheckCircle2, ArrowsClockwise as RefreshCw, Check } from '@phosphor-icons/react';
import { supabase } from '../../lib/supabaseClient';
import { getErrorLogsAction, resolveErrorLogAction } from '../../lib/actions';

export default function ErrorMonitorPanel({ toast }) {
  const [health, setHealth] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showResolved, setShowResolved] = useState(false);
  const [resolvingId, setResolvingId] = useState(null);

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

  const openLogs = logs.filter((l) => !l.resolved);
  const visibleLogs = showResolved ? logs : openLogs;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--ink-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Activity size={14} color="var(--brand-accent)" /> Live Production Health &amp; Error Monitor
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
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
              {health ? `DB ping: ${health.dbLatencyMs}ms · Open errors: ${openLogs.length}` : 'Probing Supabase connectivity'}
            </div>
          </div>
        </div>
        <code style={{ fontSize: '0.72rem', padding: '4px 8px', borderRadius: '6px', background: 'var(--surface-elevated)', color: 'var(--ink-secondary)', border: '1px solid var(--hairline-border)' }}>
          GET /api/health
        </code>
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
          visibleLogs.slice(0, 25).map((item, idx) => (
            <div
              key={item.id}
              style={{
                padding: '12px 16px',
                borderBottom: idx < Math.min(visibleLogs.length, 25) - 1 ? '1px solid var(--hairline-border)' : 'none',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '12px',
                opacity: item.resolved ? 0.65 : 1,
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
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
              </div>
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
                    padding: '5px 10px',
                    borderRadius: '999px',
                    border: '1px solid rgba(22, 163, 74, 0.35)',
                    background: 'rgba(22, 163, 74, 0.1)',
                    color: '#16a34a',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  <Check size={12} /> {resolvingId === item.id ? 'Saving...' : 'Resolve'}
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
