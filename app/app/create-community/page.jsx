"use client";
import React, { Suspense } from 'react';
import { useRouter } from 'next/navigation';
import AppHeader from '../../src/components/AppHeader';
import CommunityOnboardingFlow from '../../src/views/CommunityOnboardingFlow';
import { useAppContext } from '../../src/context/AppContext';

export default function CreateCommunityPage() {
  const router = useRouter();
  const { user, isLoading } = useAppContext();

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--surface-canvas)', color: 'var(--ink-primary)' }}>
      <AppHeader
        title="Start a Community"
        showBack={true}
        onBack={() => router.push('/app')}
      />
      <div style={{ maxWidth: '640px', margin: '0 auto', padding: '16px 16px 80px' }}>
        {!isLoading && !user?.id ? (
          <div
            style={{
              marginTop: '40px',
              padding: '32px 24px',
              borderRadius: '20px',
              background: 'var(--surface-card)',
              border: '1px solid var(--hairline-border)',
              textAlign: 'center',
            }}
          >
            <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.35rem', fontWeight: 800, margin: '0 0 10px' }}>
              Sign in to start a community
            </h2>
            <p style={{ color: 'var(--ink-secondary)', fontSize: '0.9rem', lineHeight: 1.5, margin: '0 0 22px' }}>
              Create a free account or sign in so we can set you up as the Founding Leader of your new group.
            </p>
            <button
              type="button"
              className="btn btn-primary interactive-press"
              onClick={() => router.push('/login?mode=signup&redirect=%2Fcreate-community')}
              style={{ padding: '12px 24px', borderRadius: '12px', fontWeight: 700 }}
            >
              Sign In / Create Account
            </button>
          </div>
        ) : (
          <Suspense fallback={<div style={{ padding: '48px 16px', textAlign: 'center', color: 'var(--ink-muted)' }}>Loading setup wizard...</div>}>
            <CommunityOnboardingFlow onComplete={() => router.push('/app')} />
          </Suspense>
        )}
      </div>
    </div>
  );
}
