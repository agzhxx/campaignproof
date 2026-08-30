'use client';

import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import './finance.css';

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

type FinanceAssignment = {
  id: string;
  campaignName?: string;
  creatorName?: string;
  currency: string;
  grossFeeMinor?: string | number;
  feeMinor?: string | number;
  commissionMinor?: string | number;
  netPayableMinor?: string | number;
  paidMinor?: string | number;
  balanceMinor?: string | number;
  paymentReady?: boolean;
  paymentStatus?: string;
  status?: string;
  dueAt?: string;
  campaign?: { name: string };
  creator?: { displayName: string };
};

type FinanceSummary = {
  assignments: FinanceAssignment[];
  totals?: Array<{
    currency: string;
    outstandingMinor?: string | number;
    paidMinor?: string | number;
    paymentReadyMinor?: string | number;
  }>;
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl}/api${path}`, {
    credentials: 'include',
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  });
  const body = response.status === 204 ? {} : await response.json();
  if (!response.ok) throw new Error(body.error?.message ?? 'Request failed.');
  return body as T;
}

function amount(value: string | number | undefined) {
  const numeric = Number(value ?? 0) / 100;
  return Number.isFinite(numeric) ? numeric : 0;
}

function money(value: string | number | undefined, currency: string) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amount(value));
}

export default function FinancePage() {
  const [organisationId, setOrganisationId] = useState('');
  const [summary, setSummary] = useState<FinanceSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState('');

  const load = useCallback(async (orgId?: string) => {
    setLoading(true);
    setError('');
    try {
      let selectedOrgId = orgId;
      if (!selectedOrgId) {
        const me = await api<{
          user: { memberships: Array<{ organisationId: string }> };
        }>('/auth/me');
        selectedOrgId = me.user.memberships[0]?.organisationId;
      }
      if (!selectedOrgId)
        throw new Error('Create or join an organisation to open finance.');
      setOrganisationId(selectedOrgId);
      const data = await api<FinanceSummary>(
        `/organisations/${selectedOrgId}/finance-summary`,
      );
      setSummary({ ...data, assignments: data.assignments ?? [] });
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Unable to load finance.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const derivedTotals = useMemo(() => {
    const result = new Map<
      string,
      { outstanding: number; paid: number; ready: number }
    >();
    for (const item of summary?.assignments ?? []) {
      const row = result.get(item.currency) ?? {
        outstanding: 0,
        paid: 0,
        ready: 0,
      };
      const balance = amount(item.balanceMinor ?? item.netPayableMinor);
      row.outstanding += balance;
      row.paid += amount(item.paidMinor);
      if (item.paymentReady) row.ready += balance;
      result.set(item.currency, row);
    }
    return [...result.entries()];
  }, [summary]);

  async function markPaid(
    event: FormEvent<HTMLFormElement>,
    assignment: FinanceAssignment,
  ) {
    event.preventDefault();
    setError('');
    setNotice('');
    setBusy(assignment.id);
    const form = new FormData(event.currentTarget);
    try {
      await api(`/assignments/${assignment.id}/mark-paid`, {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify({
          amountMinor: form.get('amountMinor'),
          currency: assignment.currency,
          paidAt: new Date(String(form.get('paidAt'))).toISOString(),
          reference: form.get('reference') || undefined,
          note: form.get('note') || undefined,
        }),
      });
      setNotice(
        `Payment recorded for ${assignment.creatorName ?? assignment.creator?.displayName ?? 'creator'}.`,
      );
      await load(organisationId);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Unable to record payment.',
      );
    } finally {
      setBusy('');
    }
  }

  return (
    <main className="finance-shell">
      <header className="finance-header">
        <div>
          <p className="finance-eyebrow">Finance workspace</p>
          <h1>Payments with a paper trail.</h1>
          <p>
            Review payment-ready work, reconcile balances, and record creator
            payouts.
          </p>
        </div>
        {organisationId && <span>Org {organisationId.slice(0, 8)}…</span>}
      </header>

      {error && <p className="finance-message error">{error}</p>}
      {notice && <p className="finance-message success">{notice}</p>}

      {loading ? (
        <section className="finance-state">Loading finance summary…</section>
      ) : !summary ? (
        <section className="finance-state">
          Finance summary is unavailable.
        </section>
      ) : (
        <>
          <section className="finance-totals" aria-label="Finance totals">
            {(summary.totals?.length
              ? summary.totals.map(
                  (total) =>
                    [
                      total.currency,
                      {
                        outstanding: amount(total.outstandingMinor),
                        paid: amount(total.paidMinor),
                        ready: amount(total.paymentReadyMinor),
                      },
                    ] as const,
                )
              : derivedTotals
            ).map(([currency, total]) => (
              <article key={currency}>
                <span>{currency}</span>
                <small>Outstanding</small>
                <strong>{money(total.outstanding * 100, currency)}</strong>
                <div>
                  <span>{money(total.ready * 100, currency)} ready</span>
                  <span>{money(total.paid * 100, currency)} paid</span>
                </div>
              </article>
            ))}
            {!summary.totals?.length && derivedTotals.length === 0 && (
              <article className="zero-total">
                <span>—</span>
                <small>Outstanding</small>
                <strong>0</strong>
                <div>No ledger activity</div>
              </article>
            )}
          </section>

          <section className="finance-list">
            <div className="finance-list-heading">
              <div>
                <p className="finance-eyebrow">Assignment ledger</p>
                <h2>Creator payouts</h2>
              </div>
              <span>{summary.assignments.length} records</span>
            </div>

            {summary.assignments.length === 0 ? (
              <div className="finance-empty">
                <h3>No finance records yet</h3>
                <p>Assignments appear here after fees are created.</p>
              </div>
            ) : (
              summary.assignments.map((assignment) => {
                const status =
                  assignment.paymentStatus ??
                  assignment.status ??
                  (assignment.paymentReady ? 'PAYMENT_READY' : 'PENDING');
                const paid = status === 'PAID';
                const balance =
                  assignment.balanceMinor ??
                  assignment.netPayableMinor ??
                  assignment.feeMinor;
                return (
                  <article className="finance-row" key={assignment.id}>
                    <div className="finance-identity">
                      <span
                        className={`payment-status ${paid ? 'paid' : assignment.paymentReady ? 'ready' : ''}`}
                      >
                        {status.replaceAll('_', ' ')}
                      </span>
                      <h3>
                        {assignment.creatorName ??
                          assignment.creator?.displayName ??
                          'Creator'}
                      </h3>
                      <p>
                        {assignment.campaignName ??
                          assignment.campaign?.name ??
                          'Campaign assignment'}
                      </p>
                    </div>
                    <dl>
                      <div>
                        <dt>Gross fee</dt>
                        <dd>
                          {money(
                            assignment.grossFeeMinor ?? assignment.feeMinor,
                            assignment.currency,
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt>Commission</dt>
                        <dd>
                          {money(
                            assignment.commissionMinor,
                            assignment.currency,
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt>Balance</dt>
                        <dd>{money(balance, assignment.currency)}</dd>
                      </div>
                    </dl>
                    {!paid && assignment.paymentReady && (
                      <details className="payment-panel">
                        <summary>Record payment</summary>
                        <form onSubmit={(event) => markPaid(event, assignment)}>
                          <label>
                            Amount in minor units
                            <input
                              name="amountMinor"
                              inputMode="numeric"
                              pattern="\d+"
                              defaultValue={String(balance ?? '')}
                              required
                            />
                          </label>
                          <label>
                            Payment date
                            <input
                              name="paidAt"
                              type="date"
                              defaultValue={new Date()
                                .toISOString()
                                .slice(0, 10)}
                              required
                            />
                          </label>
                          <label>
                            Reference
                            <input
                              name="reference"
                              placeholder="Transfer or invoice reference"
                            />
                          </label>
                          <label>
                            Note
                            <input
                              name="note"
                              placeholder="Optional internal note"
                            />
                          </label>
                          <button disabled={busy === assignment.id}>
                            {busy === assignment.id
                              ? 'Recording…'
                              : 'Confirm payment'}
                          </button>
                        </form>
                      </details>
                    )}
                    {!paid && !assignment.paymentReady && (
                      <p className="not-ready">
                        Publication or reporting requirements are still
                        outstanding.
                      </p>
                    )}
                  </article>
                );
              })
            )}
          </section>
        </>
      )}
    </main>
  );
}
