'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import './creator.css';

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Assignment = {
  id: string;
  status: string;
  feeMinor: string;
  currency: string;
  deadlineAt?: string;
  campaign: {
    name: string;
    objective?: string;
    brand: { name: string };
    requirements: Array<{ id: string; kind: string; value: string }>;
  };
  deliverables: Array<{
    id: string;
    title: string;
    format: string;
    status: string;
  }>;
};

export default function CreatorAssignmentsPage() {
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const response = await fetch(`${apiUrl}/api/creator/assignments`, {
      credentials: 'include',
    });
    const body = await response.json();
    if (!response.ok)
      throw new Error(body.error?.message ?? 'Could not load assignments.');
    setAssignments(body.assignments);
  }, []);
  useEffect(() => {
    load().catch((reason: Error) => setError(reason.message));
  }, [load]);
  async function decide(id: string, decision: 'accept' | 'decline') {
    const response = await fetch(
      `${apiUrl}/api/assignments/${id}/${decision}`,
      { method: 'POST', credentials: 'include' },
    );
    const body = await response.json();
    if (!response.ok)
      return setError(body.error?.message ?? 'Could not update assignment.');
    await load();
  }
  return (
    <main className="creator-shell">
      <header>
        <p className="eyebrow">Creator portal</p>
        <h1>Your assignments</h1>
        <p>
          Review the brief, deliverables, deadline, and agreed fee from your
          phone.
        </p>
      </header>
      {error && <p className="creator-error">{error}</p>}
      <section className="assignment-list">
        {assignments.map((assignment) => (
          <article key={assignment.id}>
            <div className="assignment-heading">
              <div>
                <span>{assignment.campaign.brand.name}</span>
                <h2>{assignment.campaign.name}</h2>
              </div>
              <strong>{assignment.status.replaceAll('_', ' ')}</strong>
            </div>
            <p>{assignment.campaign.objective}</p>
            <h3>Requirements</h3>
            <ul>
              {assignment.campaign.requirements.map((requirement) => (
                <li key={requirement.id}>
                  {requirement.kind === 'PROHIBITED' ? 'Do not: ' : ''}
                  {requirement.value}
                </li>
              ))}
            </ul>
            <h3>Deliverables</h3>
            <ul>
              {assignment.deliverables.map((deliverable) => (
                <li key={deliverable.id}>
                  {deliverable.title} · {deliverable.format}
                  {assignment.status === 'ACCEPTED' && (
                    <>
                      {' · '}
                      <Link
                        href={`/creator/deliverables/${deliverable.id}/submit`}
                      >
                        Submit draft
                      </Link>
                    </>
                  )}
                </li>
              ))}
            </ul>
            <div className="assignment-meta">
              <span>
                {assignment.feeMinor} {assignment.currency} minor units
              </span>
              {assignment.deadlineAt && (
                <span>
                  Due {new Date(assignment.deadlineAt).toLocaleDateString()}
                </span>
              )}
            </div>
            {assignment.status === 'INVITED' && (
              <div className="creator-actions">
                <button onClick={() => decide(assignment.id, 'accept')}>
                  Accept assignment
                </button>
                <button
                  className="secondary"
                  onClick={() => decide(assignment.id, 'decline')}
                >
                  Decline
                </button>
              </div>
            )}
          </article>
        ))}
      </section>
    </main>
  );
}
