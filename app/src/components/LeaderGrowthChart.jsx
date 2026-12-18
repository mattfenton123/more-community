"use client";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip } from 'recharts';

function GrowthTooltip({ active, payload, label }) {
  if (!active || !Array.isArray(payload) || payload.length === 0) return null;
  const row = payload[0]?.payload || {};
  const total = Number(row.count ?? 0);
  const gained = Number(row.newMembers ?? 0);

  return (
    <div
      style={{
        background: 'var(--surface-card)',
        border: '1px solid var(--hairline-border-strong)',
        borderRadius: '10px',
        padding: '9px 12px',
        color: 'var(--ink-primary)',
        fontSize: '0.8rem',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.2)',
      }}
    >
      <div style={{ fontWeight: 700, marginBottom: '4px', color: 'var(--ink-primary)' }}>
        Week ending {row.fullLabel || label}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
        <span style={{ color: 'var(--ink-secondary)' }}>Total members</span>
        <strong style={{ color: 'var(--brand-accent)' }}>{total}</strong>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px', marginTop: '2px' }}>
        <span style={{ color: 'var(--ink-secondary)' }}>Joined that week</span>
        <strong style={{ color: gained > 0 ? '#10b981' : 'var(--ink-muted)' }}>
          {gained > 0 ? `+${gained}` : '0'}
        </strong>
      </div>
    </div>
  );
}

export default function LeaderGrowthChart({ weeks = [] }) {
  const latestTotal = weeks.length > 0 ? Number(weeks[weeks.length - 1]?.count ?? 0) : 0;
  const totalAddedInWindow = weeks.reduce((sum, w) => sum + Number(w?.newMembers ?? 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', fontSize: '0.75rem' }}>
        <span style={{ color: 'var(--ink-secondary)' }}>
          Current total: <strong style={{ color: 'var(--ink-primary)' }}>{latestTotal}</strong> member{latestTotal === 1 ? '' : 's'}
        </span>
        <span
          style={{
            fontWeight: 700,
            color: totalAddedInWindow > 0 ? '#10b981' : 'var(--ink-muted)',
            background: totalAddedInWindow > 0 ? 'rgba(16, 185, 129, 0.12)' : 'var(--surface-elevated)',
            padding: '2px 8px',
            borderRadius: '99px',
          }}
        >
          {totalAddedInWindow > 0 ? `+${totalAddedInWindow} joined in last 7 weeks` : 'Steady over last 7 weeks'}
        </span>
      </div>
      <div style={{ height: '155px', width: '100%' }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={weeks} margin={{ top: 8, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--brand-accent)" stopOpacity={0.35} />
                <stop offset="95%" stopColor="var(--brand-accent)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--hairline-border)" />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: 'var(--ink-muted)' }}
              dy={8}
            />
            <YAxis
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: 'var(--ink-muted)' }}
              domain={[0, (dataMax) => Math.max(2, Math.ceil(dataMax * 1.15))]}
            />
            <RechartsTooltip content={<GrowthTooltip />} cursor={{ stroke: 'var(--hairline-border-strong)', strokeWidth: 1, strokeDasharray: '4 4' }} />
            <Area
              type="monotone"
              dataKey="count"
              stroke="var(--brand-accent)"
              strokeWidth={2.5}
              fillOpacity={1}
              fill="url(#colorCount)"
              dot={{ r: 3, fill: 'var(--brand-accent)', strokeWidth: 0 }}
              activeDot={{ r: 5.5, fill: 'var(--brand-accent)', stroke: '#FFFFFF', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
