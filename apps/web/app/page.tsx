const workflow = [
  'Structured campaign brief',
  'Creator submission',
  'Versioned review and approval',
  'Publication evidence',
  'Payment-ready status',
];

export default function HomePage() {
  return (
    <main>
      <section className="hero">
        <p className="eyebrow">CampaignProof</p>
        <h1>From brief to proof to payment.</h1>
        <p className="lede">
          One auditable workflow for creator assignments, content review,
          publication evidence, and campaign reconciliation.
        </p>
        <ol>
          {workflow.map((step, index) => (
            <li key={step}>
              <span>{String(index + 1).padStart(2, '0')}</span>
              {step}
            </li>
          ))}
        </ol>
        <p className="status">Foundation environment ready</p>
        <p>
          <Link href="/register">Create an account</Link>
          {' · '}
          <Link href="/login">Sign in</Link>
        </p>
      </section>
    </main>
  );
}
import Link from 'next/link';
