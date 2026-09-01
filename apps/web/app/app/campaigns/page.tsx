'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import './workspace.css';

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
type Item = {
  id: string;
  name?: string;
  displayName?: string;
  status?: string;
};

async function api(path: string, init?: RequestInit) {
  const response = await fetch(`${apiUrl}/api${path}`, {
    credentials: 'include',
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error?.message ?? 'Request failed.');
  return body;
}

export default function CampaignWorkspacePage() {
  const [organisationId, setOrganisationId] = useState('');
  const [brands, setBrands] = useState<Item[]>([]);
  const [creators, setCreators] = useState<Item[]>([]);
  const [campaigns, setCampaigns] = useState<Item[]>([]);
  const [error, setError] = useState('');
  const [invitePath, setInvitePath] = useState('');

  const refresh = useCallback(async (orgId: string) => {
    const [brandData, creatorData, campaignData] = await Promise.all([
      api(`/organisations/${orgId}/brands`),
      api(`/organisations/${orgId}/creators`),
      api(`/organisations/${orgId}/campaigns`),
    ]);
    setBrands(brandData.brands);
    setCreators(creatorData.creators);
    setCampaigns(campaignData.campaigns);
  }, []);

  useEffect(() => {
    api('/auth/me')
      .then((body) => {
        const orgId = body.user.memberships[0]?.organisationId;
        if (!orgId)
          throw new Error('Create an organisation before opening campaigns.');
        setOrganisationId(orgId);
        return refresh(orgId);
      })
      .catch((reason: Error) => setError(reason.message));
  }, [refresh]);

  async function submit(
    event: FormEvent<HTMLFormElement>,
    action: (form: FormData) => Promise<void>,
  ) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setError('');
    try {
      await action(new FormData(formElement));
      formElement.reset();
      await refresh(organisationId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Request failed.');
    }
  }

  return (
    <main className="workspace-shell">
      <header>
        <p className="eyebrow">Manager workspace</p>
        <h1>Campaign operations</h1>
        <p>
          Create the records needed to invite a creator into a structured
          campaign.
        </p>
      </header>
      {error && <p className="workspace-error">{error}</p>}
      <section className="workspace-grid">
        <form
          onSubmit={(event) =>
            submit(event, async (form) => {
              await api(`/organisations/${organisationId}/brands`, {
                method: 'POST',
                body: JSON.stringify({
                  name: form.get('name'),
                  contactEmail: form.get('email') || undefined,
                }),
              });
            })
          }
        >
          <span>01</span>
          <h2>Add a brand</h2>
          <input
            aria-label="Brand name"
            name="name"
            placeholder="Vela Energy"
            required
          />
          <input
            aria-label="Brand contact email"
            name="email"
            type="email"
            placeholder="Brand contact email"
          />
          <button>Add brand</button>
        </form>
        <form
          onSubmit={(event) =>
            submit(event, async (form) => {
              await api(`/organisations/${organisationId}/creators`, {
                method: 'POST',
                body: JSON.stringify({
                  displayName: form.get('name'),
                  email: form.get('email'),
                }),
              });
            })
          }
        >
          <span>02</span>
          <h2>Add a creator</h2>
          <input
            aria-label="Creator name"
            name="name"
            placeholder="Creator name"
            required
          />
          <input
            aria-label="Creator login email"
            name="email"
            type="email"
            placeholder="Creator login email"
            required
          />
          <button>Add creator</button>
        </form>
        <form
          onSubmit={(event) =>
            submit(event, async (form) => {
              await api(`/organisations/${organisationId}/campaigns`, {
                method: 'POST',
                body: JSON.stringify({
                  brandId: form.get('brandId'),
                  name: form.get('name'),
                  objective: form.get('objective'),
                  currency: 'KZT',
                  requirements: [
                    {
                      kind: 'REQUIRED',
                      type: 'DISCLOSURE',
                      value: form.get('requirement'),
                    },
                  ],
                }),
              });
            })
          }
        >
          <span>03</span>
          <h2>Create a campaign</h2>
          <select
            aria-label="Campaign brand"
            name="brandId"
            required
            defaultValue=""
          >
            <option value="" disabled>
              Select brand
            </option>
            {brands.map((brand) => (
              <option value={brand.id} key={brand.id}>
                {brand.name}
              </option>
            ))}
          </select>
          <input
            aria-label="Campaign name"
            name="name"
            placeholder="Campaign name"
            required
          />
          <textarea
            aria-label="Campaign objective"
            name="objective"
            placeholder="Campaign objective"
          />
          <input
            aria-label="Required disclosure"
            name="requirement"
            placeholder="#ad disclosure"
            required
          />
          <button>Create campaign</button>
        </form>
        <form
          onSubmit={(event) =>
            submit(event, async (form) => {
              const result = await api(
                `/campaigns/${form.get('campaignId')}/assignments`,
                {
                  method: 'POST',
                  body: JSON.stringify({
                    creatorId: form.get('creatorId'),
                    feeMinor: form.get('feeMinor'),
                    currency: 'KZT',
                    revisionAllowance: 1,
                    deliverables: [
                      { title: form.get('title'), format: form.get('format') },
                    ],
                  }),
                },
              );
              const invitation = await api(
                `/assignments/${result.assignment.id}/invitation`,
                { method: 'POST' },
              );
              setInvitePath(invitation.invitation.invitePath);
            })
          }
        >
          <span>04</span>
          <h2>Assign and invite</h2>
          <select
            aria-label="Assignment campaign"
            name="campaignId"
            required
            defaultValue=""
          >
            <option value="" disabled>
              Select campaign
            </option>
            {campaigns.map((campaign) => (
              <option value={campaign.id} key={campaign.id}>
                {campaign.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Assignment creator"
            name="creatorId"
            required
            defaultValue=""
          >
            <option value="" disabled>
              Select creator
            </option>
            {creators.map((creator) => (
              <option value={creator.id} key={creator.id}>
                {creator.displayName}
              </option>
            ))}
          </select>
          <input
            aria-label="Deliverable title"
            name="title"
            placeholder="Instagram Reel"
            required
          />
          <input
            aria-label="Deliverable format"
            name="format"
            placeholder="REEL"
            required
          />
          <input
            aria-label="Assignment fee in minor units"
            name="feeMinor"
            inputMode="numeric"
            pattern="\d+"
            placeholder="Fee in minor units"
            required
          />
          <button>Create invitation</button>
        </form>
      </section>
      {invitePath && (
        <aside className="invite-result">
          <strong>Creator invitation ready</strong>
          <a href={invitePath}>{`${location.origin}${invitePath}`}</a>
        </aside>
      )}
      <section className="record-summary">
        <div>
          <strong>{brands.length}</strong>
          <span>brands</span>
        </div>
        <div>
          <strong>{creators.length}</strong>
          <span>creators</span>
        </div>
        <div>
          <strong>{campaigns.length}</strong>
          <span>campaigns</span>
        </div>
      </section>
      <section className="campaign-list">
        <p className="eyebrow">Campaigns</p>
        {campaigns.map((campaign) => (
          <article key={campaign.id}>
            <div>
              <h2>{campaign.name}</h2>
              <span>{campaign.status}</span>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
