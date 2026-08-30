'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import '../../auth-form.css';

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

export default function CreatorInvitationPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const returnTo = `/invite/${token}`;
  const [invitation, setInvitation] = useState<any>();
  const [error, setError] = useState('');
  useEffect(() => {
    fetch(`${apiUrl}/api/creator-invitations/${token}`)
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error?.message);
        setInvitation(body.invitation);
      })
      .catch((reason: Error) => setError(reason.message));
  }, [token]);
  async function redeem() {
    const response = await fetch(`${apiUrl}/api/creator-invitations/redeem`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token }),
    });
    const body = await response.json();
    if (response.status === 401)
      return setError(
        'Sign in or create an account with the invited email, then return to this link.',
      );
    if (!response.ok) return setError(body.error?.message);
    router.push('/creator/assignments');
  }
  return (
    <main className="auth-shell">
      <section className="auth-card">
        <p className="eyebrow">Creator invitation</p>
        {error && <p className="auth-error">{error}</p>}
        {invitation && (
          <>
            <h1>{invitation.campaign.name}</h1>
            <p>
              {invitation.campaign.brand.name} invited {invitation.creatorName}{' '}
              to complete {invitation.deliverables.length} deliverable(s).
            </p>
            <button onClick={redeem}>Claim invitation</button>
            <p className="auth-link">
              <Link href={`/login?returnTo=${encodeURIComponent(returnTo)}`}>
                Sign in
              </Link>{' '}
              ·{' '}
              <Link href={`/register?returnTo=${encodeURIComponent(returnTo)}`}>
                Create account
              </Link>
            </p>
          </>
        )}
      </section>
    </main>
  );
}
