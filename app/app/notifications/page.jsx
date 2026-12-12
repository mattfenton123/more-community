"use client";
import { useRouter as useNavigate } from 'next/navigation';
import { Bell } from '@phosphor-icons/react';
import NotificationsFeed from '../../src/components/NotificationsFeed';
import AppHeader from '../../src/components/AppHeader';
import { useAppContext } from '../../src/context/AppContext';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { user, isLoading } = useAppContext();

  return (
    <div
      className="view-notifications"
      style={{
        minHeight: '100dvh',
        background: 'var(--surface-canvas)',
        display: 'flex',
        flexDirection: 'column',
        paddingBottom: '96px',
      }}
    >
      <AppHeader title="Notifications" showBack={true} />
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'center',
          padding: '20px 16px 32px',
          overflowY: 'auto',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '520px',
            borderRadius: '18px',
            overflow: 'hidden',
          }}
        >
          {isLoading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }} aria-label="Loading notifications">
              {[1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className="skeleton-shimmer"
                  style={{
                    height: '74px',
                    borderRadius: '14px',
                    background: 'var(--surface-card)',
                    border: '1px solid var(--hairline-border)',
                  }}
                />
              ))}
            </div>
          ) : !user?.id ? (
            <div
              style={{
                textAlign: 'center',
                padding: '40px 24px',
                background: 'var(--surface-card)',
                border: '1px solid var(--hairline-border)',
                borderRadius: '20px',
              }}
            >
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: 'var(--brand-accent-soft)',
                  color: 'var(--brand-accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 14px',
                }}
              >
                <Bell size={26} />
              </div>
              <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.2rem', color: 'var(--ink-primary)', margin: '0 0 8px' }}>
                Sign in to view your notifications
              </h2>
              <p style={{ color: 'var(--ink-secondary)', fontSize: '0.88rem', lineHeight: 1.5, margin: '0 0 20px' }}>
                Get event reminders, RSVP updates, community announcements, and replies in one place.
              </p>
              <button
                type="button"
                onClick={() => navigate.push('/login?redirect=/notifications')}
                className="btn btn-primary interactive-press"
                style={{ padding: '11px 24px', borderRadius: '999px', color: '#FFFFFF', fontWeight: 700 }}
              >
                Sign In
              </button>
            </div>
          ) : (
            <NotificationsFeed onClose={() => navigate.back()} isModal={false} />
          )}
        </div>
      </div>
    </div>
  );
}
