'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import '../auth-form.css';

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export default function LoginPage() {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [signedIn, setSignedIn] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const response = await fetch(`${apiUrl}/api/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: form.get('email'),
        password: form.get('password'),
      }),
    });
    const body = await response.json();
    setLoading(false);
    if (!response.ok) {
      setError(body.error?.message ?? 'Sign-in failed.');
      return;
    }
    const returnTo = new URLSearchParams(window.location.search).get(
      'returnTo',
    );
    if (returnTo?.startsWith('/')) {
      window.location.assign(returnTo);
      return;
    }
    setSignedIn(true);
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <p className="eyebrow">CampaignProof</p>
        <h1>{signedIn ? 'Welcome back' : 'Sign in'}</h1>
        {signedIn ? (
          <p>Your secure CampaignProof session is active.</p>
        ) : (
          <>
            <p>Continue managing briefs, reviews, proof, and payments.</p>
            {error && <p className="auth-error">{error}</p>}
            <form onSubmit={submit}>
              <label>
                Email address
                <input name="email" type="email" required />
              </label>
              <label>
                Password
                <input name="password" type="password" required />
              </label>
              <button disabled={loading} type="submit">
                {loading ? 'Signing in…' : 'Sign in'}
              </button>
            </form>
            <p className="auth-link">
              Need an account? <Link href="/register">Create one</Link>
            </p>
          </>
        )}
      </section>
    </main>
  );
}
