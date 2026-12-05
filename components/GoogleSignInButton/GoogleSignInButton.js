'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import SubmitButton from '@/components/SubmitButton/SubmitButton';
import FormMessage from '@/components/FormMessage/FormMessage';
import styles from './GoogleSignInButton.module.css';

/**
 * "Continue with Google" (Google is configured as a provider in Supabase; nothing Google-specific lives here).
 * Uses the existing browser Supabase client (PKCE): Supabase sends the user to Google, then back to our
 * /auth/callback route, which exchanges the code for a session with the server client and redirects to `next`.
 * New Google users get a student profile from the existing on_auth_user_created trigger.
 */
export default function GoogleSignInButton({ next = '/dashboard' }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Coming back with the browser's Back button can restore this page from cache with the spinner still on.
  useEffect(() => {
    const reset = (event) => { if (event.persisted) setLoading(false); };
    window.addEventListener('pageshow', reset);
    return () => window.removeEventListener('pageshow', reset);
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');

    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;
    try {
      const { error: oauthError } = await createClient().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });
      if (oauthError) throw oauthError;
      // On success the browser is already leaving for Google; keep the button busy.
    } catch (failure) {
      console.error('Google sign-in could not start:', failure?.message);
      setError('Google sign-in could not be started. Please try again.');
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={styles.wrapper}>
      <div className={styles.divider}><span>or</span></div>
      <FormMessage state={error ? { error } : null} />
      <SubmitButton variant="outline" pending={loading} loading={loading}>
        <svg className={styles.icon} viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        {loading ? 'Redirecting to Google...' : 'Continue with Google'}
      </SubmitButton>
    </form>
  );
}
