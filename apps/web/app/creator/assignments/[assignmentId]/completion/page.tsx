'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import './completion.css';

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

type PublicationProof = {
  id: string;
  platform: string;
  publicUrl: string;
  publishedAt: string;
  disclosureConfirmed: boolean;
  metrics?: MetricSnapshot[];
};

type MetricSnapshot = {
  id: string;
  checkpoint: string;
  capturedAt: string;
  views?: number | string;
  reach?: number | string;
  likes?: number | string;
  comments?: number | string;
  shares?: number | string;
  saves?: number | string;
  clicks?: number | string;
  conversions?: number | string;
};

type Deliverable = {
  id: string;
  title: string;
  format: string;
  status: string;
  publicationProof?: PublicationProof | null;
  publicationProofs?: PublicationProof[];
};

type Assignment = {
  id: string;
  status: string;
  organisationId?: string;
  campaign: { name: string; brand: { name: string } };
  deliverables: Deliverable[];
};

type MeResponse = {
  user: {
    memberships: Array<{ organisationId: string }>;
  };
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl}/api${path}`, {
    credentials: 'include',
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  });
  const body = response.status === 204 ? {} : await response.json();
  if (!response.ok) {
    throw new Error(
      body.error?.message ?? 'The request could not be completed.',
    );
  }
  return body as T;
}

function proofFor(deliverable: Deliverable) {
  return deliverable.publicationProof ?? deliverable.publicationProofs?.[0];
}

function metricValue(form: FormData, name: string) {
  const value = form.get(name);
  return value === null || value === '' ? undefined : Number(value);
}

export default function AssignmentCompletionPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>;
}) {
  const [assignmentId, setAssignmentId] = useState('');
  const [organisationId, setOrganisationId] = useState('');
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async (id: string) => {
    setLoading(true);
    setError('');
    try {
      const [me, assignmentData] = await Promise.all([
        api<MeResponse>('/auth/me'),
        api<{ assignments: Assignment[] }>('/creator/assignments'),
      ]);
      const match = assignmentData.assignments.find((item) => item.id === id);
      if (!match) throw new Error('This assignment is not available to you.');
      setOrganisationId(
        match.organisationId ?? me.user.memberships[0]?.organisationId ?? '',
      );
      setAssignment(match);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Unable to load assignment.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    params.then(({ assignmentId: id }) => {
      setAssignmentId(id);
      void load(id);
    });
  }, [load, params]);

  async function submitProof(
    event: FormEvent<HTMLFormElement>,
    deliverableId: string,
  ) {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(`proof-${deliverableId}`);
    const form = new FormData(event.currentTarget);
    try {
      await api(`/deliverables/${deliverableId}/publication-proof`, {
        method: 'POST',
        body: JSON.stringify({
          platform: form.get('platform'),
          publicUrl: form.get('publicUrl'),
          publishedAt: new Date(String(form.get('publishedAt'))).toISOString(),
          evidenceUrl: form.get('evidenceUrl') || undefined,
          disclosureConfirmed: form.get('disclosureConfirmed') === 'on',
        }),
      });
      setNotice('Publication proof submitted.');
      await load(assignmentId);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Unable to submit proof.',
      );
    } finally {
      setBusy('');
    }
  }

  async function submitMetrics(
    event: FormEvent<HTMLFormElement>,
    proofId: string,
  ) {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(`metrics-${proofId}`);
    const form = new FormData(event.currentTarget);
    try {
      await api(`/publication-proofs/${proofId}/metrics`, {
        method: 'POST',
        body: JSON.stringify({
          checkpoint: form.get('checkpoint'),
          capturedAt: new Date().toISOString(),
          views: metricValue(form, 'views'),
          reach: metricValue(form, 'reach'),
          likes: metricValue(form, 'likes'),
          comments: metricValue(form, 'comments'),
          shares: metricValue(form, 'shares'),
          saves: metricValue(form, 'saves'),
          clicks: metricValue(form, 'clicks'),
          conversions: metricValue(form, 'conversions'),
        }),
      });
      setNotice('Metric snapshot saved.');
      event.currentTarget.reset();
      await load(assignmentId);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Unable to save metrics.',
      );
    } finally {
      setBusy('');
    }
  }

  if (loading) {
    return (
      <main className="completion-state">Loading completion workspace…</main>
    );
  }

  if (!assignment) {
    return (
      <main className="completion-state error-state">
        <p>{error || 'Assignment not found.'}</p>
        <Link href="/creator/assignments">Return to assignments</Link>
      </main>
    );
  }

  return (
    <main className="completion-shell">
      <header className="completion-header">
        <div>
          <Link href="/creator/assignments">← Assignments</Link>
          <p className="completion-eyebrow">Publication & reporting</p>
          <h1>Complete your campaign</h1>
          <p>
            {assignment.campaign.brand.name} · {assignment.campaign.name}
          </p>
        </div>
        <span>{assignment.status.replaceAll('_', ' ')}</span>
      </header>

      {organisationId && (
        <p className="tenant-note">
          Workspace secured to organisation {organisationId.slice(0, 8)}…
        </p>
      )}
      {error && <p className="completion-message is-error">{error}</p>}
      {notice && <p className="completion-message is-success">{notice}</p>}

      <section className="completion-list">
        {assignment.deliverables.length === 0 && (
          <div className="completion-empty">
            <h2>No deliverables yet</h2>
            <p>
              Your campaign manager has not added a deliverable to complete.
            </p>
          </div>
        )}
        {assignment.deliverables.map((deliverable, index) => {
          const proof = proofFor(deliverable);
          return (
            <article className="completion-card" key={deliverable.id}>
              <div className="completion-card-heading">
                <div>
                  <small>
                    Deliverable {String(index + 1).padStart(2, '0')}
                  </small>
                  <h2>{deliverable.title}</h2>
                  <p>
                    {deliverable.format} ·{' '}
                    {deliverable.status.replaceAll('_', ' ')}
                  </p>
                </div>
                <span className={proof ? 'done' : ''}>
                  {proof ? 'Proof added' : 'Proof needed'}
                </span>
              </div>

              {!proof ? (
                <form
                  className="completion-form"
                  onSubmit={(event) => submitProof(event, deliverable.id)}
                >
                  <h3>Publication proof</h3>
                  <label>
                    Platform
                    <select name="platform" required defaultValue="">
                      <option value="" disabled>
                        Select a platform
                      </option>
                      <option>Instagram</option>
                      <option>TikTok</option>
                      <option>YouTube</option>
                      <option>Other</option>
                    </select>
                  </label>
                  <label className="wide-field">
                    Public post URL
                    <input
                      name="publicUrl"
                      type="url"
                      placeholder="https://…"
                      required
                    />
                  </label>
                  <label>
                    Published at
                    <input name="publishedAt" type="datetime-local" required />
                  </label>
                  <label>
                    Evidence URL <small>(optional)</small>
                    <input
                      name="evidenceUrl"
                      type="url"
                      placeholder="Screenshot or recording link"
                    />
                  </label>
                  <label className="checkbox-field wide-field">
                    <input
                      name="disclosureConfirmed"
                      type="checkbox"
                      required
                    />
                    I confirm the required advertising disclosure is visible.
                  </label>
                  <button disabled={busy === `proof-${deliverable.id}`}>
                    {busy === `proof-${deliverable.id}`
                      ? 'Submitting…'
                      : 'Submit publication proof'}
                  </button>
                </form>
              ) : (
                <>
                  <div className="proof-summary">
                    <div>
                      <small>Platform</small>
                      <strong>{proof.platform}</strong>
                    </div>
                    <div>
                      <small>Published</small>
                      <strong>
                        {new Date(proof.publishedAt).toLocaleDateString()}
                      </strong>
                    </div>
                    <a href={proof.publicUrl} target="_blank" rel="noreferrer">
                      View live post ↗
                    </a>
                  </div>

                  <div className="metric-history">
                    <h3>Reported snapshots</h3>
                    {!proof.metrics?.length ? (
                      <p>
                        No metrics reported yet. Add the first checkpoint below.
                      </p>
                    ) : (
                      <div className="snapshot-grid">
                        {proof.metrics.map((metric) => (
                          <div key={metric.id}>
                            <strong>
                              {metric.checkpoint.replaceAll('_', ' ')}
                            </strong>
                            <span>{metric.views ?? '—'} views</span>
                            <small>
                              {new Date(metric.capturedAt).toLocaleDateString()}
                            </small>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <form
                    className="completion-form metrics-form"
                    onSubmit={(event) => submitMetrics(event, proof.id)}
                  >
                    <h3>Add metric snapshot</h3>
                    <label>
                      Checkpoint
                      <select
                        name="checkpoint"
                        required
                        defaultValue="24_HOURS"
                      >
                        <option value="24_HOURS">24 hours</option>
                        <option value="7_DAYS">7 days</option>
                        <option value="30_DAYS">30 days</option>
                        <option value="CUSTOM">Custom</option>
                      </select>
                    </label>
                    {[
                      'views',
                      'reach',
                      'likes',
                      'comments',
                      'shares',
                      'saves',
                      'clicks',
                      'conversions',
                    ].map((metric) => (
                      <label key={metric}>
                        {metric.charAt(0).toUpperCase() + metric.slice(1)}
                        <input
                          name={metric}
                          type="number"
                          inputMode="numeric"
                          min="0"
                          placeholder="0"
                        />
                      </label>
                    ))}
                    <button disabled={busy === `metrics-${proof.id}`}>
                      {busy === `metrics-${proof.id}`
                        ? 'Saving…'
                        : 'Save snapshot'}
                    </button>
                  </form>
                </>
              )}
            </article>
          );
        })}
      </section>
    </main>
  );
}
