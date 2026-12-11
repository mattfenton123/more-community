"use client";
import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '../lib/supabaseClient';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [authUser, setAuthUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const safetyTimeout = setTimeout(() => {
      if (mounted) setIsLoading(false);
    }, 2000);

    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      clearTimeout(safetyTimeout);
      setSession(session);
      setAuthUser(session?.user ?? null);
      setIsLoading(false);
    }).catch(err => {
      if (!mounted) return;
      clearTimeout(safetyTimeout);
      console.warn('Error fetching auth session:', err);
      setIsLoading(false);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      clearTimeout(safetyTimeout);
      setSession(session);
      setAuthUser(session?.user ?? null);
      setIsLoading(false);
    });

    return () => {
      mounted = false;
      clearTimeout(safetyTimeout);
      subscription.unsubscribe();
    };
  }, []);

  const signUpWithEmail = async (email, password, name) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: name }
      }
    });
    return { data, error };
  };

  const signInWithEmail = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { data, error };
  };

  const buildOAuthCallbackUrl = (redirectPath = '/app') => {
    if (typeof window === 'undefined') return undefined;
    const safePath = typeof redirectPath === 'string' && /^\/(?!\/)/.test(redirectPath) ? redirectPath : '/app';
    return `${window.location.origin}/auth/callback?next=${encodeURIComponent(safePath)}`;
  };

  const signInWithGoogle = async (redirectPath = '/app') => {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: buildOAuthCallbackUrl(redirectPath),
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account',
        },
      }
    });
    return { data, error };
  };

  const signInWithApple = async (redirectPath = '/app') => {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'apple',
      options: {
        redirectTo: buildOAuthCallbackUrl(redirectPath),
      }
    });
    return { data, error };
  };

  const signInWithFacebook = async (redirectPath = '/app') => {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'facebook',
      options: {
        redirectTo: buildOAuthCallbackUrl(redirectPath),
      }
    });
    return { data, error };
  };

  const resetPassword = async (email) => {
    const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}/update-password` : undefined;
    const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });
    return { data, error };
  };

  const resendConfirmationEmail = async (email) => {
    const { data, error } = await supabase.auth.resend({
      type: 'signup',
      email,
    });
    return { data, error };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setAuthUser(null);
  };

  return (
    <AuthContext.Provider value={{
      session,
      authUser,
      isLoading,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      signInWithApple,
      signInWithFacebook,
      resetPassword,
      resendConfirmationEmail,
      signOut,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

