'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import '../auth-form.css';

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export default function RegisterPage() {
  const [step, setStep] = useState<'account' | 'organisation' | 'complete'>(
    'account',
  );
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [organisationName, setOrganisationName] = useState('');

  async function submitAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    const form = new FormData(event.currentTarget);
    const response = await fetch(`${apiUrl}/api/auth/register`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        displayName: form.get('displayName'),
        email: form.get('email'),
        password: form.get('password'),
      }),
    });
    const body = await response.json();
    setLoading(false);
    if (!response.ok) {
      setError(body.error?.message ?? 'Account creation failed.');
      return;
    }
    const returnTo = new URLSearchParams(window.location.search).get(
      'returnTo',
    );
    if (returnTo?.startsWith('/')) {
      window.location.assign(returnTo);
      return;
    }
    setStep('organisation');
  }

  async function submitOrganisation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    const response = await fetch(`${apiUrl}/api/organisations`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: organisationName,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
    });
    const body = await response.json();
    setLoading(false);
    if (!response.ok) {
      setError(body.error?.message ?? 'Organisation creation failed.');
      return;
    }
    setStep('complete');
  }

  return (
    <main className="auth-shell">
      <section className="auth-card">
        <p className="eyebrow">CampaignProof</p>
        {step === 'account' && (
          <>
            <h1>Create your account</h1>
            <p>Start the auditable workflow for your creator campaigns.</p>
            {error && <p className="auth-error">{error}</p>}
            <form onSubmit={submitAccount}>
              <label>
                Your name
                <input name="displayName" minLength={2} required />
              </label>
              <label>
                Email address
                <input name="email" type="email" required />
              </label>
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  minLength={12}
                  required
                />
              </label>
              <button disabled={loading} type="submit">
                {loading ? 'Creating account…' : 'Continue'}
              </button>
            </form>
            <p className="auth-link">
              Already have an account? <Link href="/login">Sign in</Link>
            </p>
          </>
        )}
        {step === 'organisation' && (
          <>
            <h1>Name your workspace</h1>
            <p>This becomes the secure tenant boundary for your team.</p>
            {error && <p className="auth-error">{error}</p>}
            <form onSubmit={submitOrganisation}>
              <label>
                Organisation name
                <input
                  value={organisationName}
                  onChange={(event) => setOrganisationName(event.target.value)}
                  minLength={2}
                  required
                />
              </label>
              <button disabled={loading} type="submit">
                {loading ? 'Creating workspace…' : 'Create workspace'}
              </button>
            </form>
          </>
        )}
        {step === 'complete' && (
          <>
            <h1>Workspace ready</h1>
            <p>
              {organisationName} is ready. Campaign creation is the next product
              milestone.
            </p>
            <p className="status">Account and tenant created securely</p>
          </>
        )}
      </section>
    </main>
  );
}
