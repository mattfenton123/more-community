"use client";
import React from 'react';
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
} from 'recharts';

export default function CouncilActivityChart({ data = [] }) {
  return (
    <div style={{ height: '280px', width: '100%' }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
          <defs>
            <linearGradient id="colorRsvpsLive" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#EB5738" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#EB5738" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="colorEventsLive" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.28} />
              <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--hairline-border)" vertical={false} />
          <XAxis dataKey="name" stroke="var(--ink-muted)" axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} stroke="var(--ink-muted)" axisLine={false} tickLine={false} />
          <RechartsTooltip
            contentStyle={{
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border-strong)',
              borderRadius: '10px',
              color: 'var(--ink-primary)',
            }}
            itemStyle={{ color: 'var(--ink-primary)' }}
          />
          <Area
            type="monotone"
            dataKey="rsvps"
            stroke="#EB5738"
            strokeWidth={3}
            fillOpacity={1}
            fill="url(#colorRsvpsLive)"
            name="Confirmed RSVPs"
          />
          <Area
            type="monotone"
            dataKey="eventsHosted"
            stroke="#3b82f6"
            strokeWidth={3}
            fillOpacity={1}
            fill="url(#colorEventsLive)"
            name="Events Hosted"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
