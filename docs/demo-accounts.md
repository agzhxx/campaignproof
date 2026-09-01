# Demo accounts

`pnpm db:seed` creates an idempotent Northstar agency dataset and two usable local accounts:

| Role         | Email                              | Default local password   |
| ------------ | ---------------------------------- | ------------------------ |
| Agency owner | `manager@demo.campaignproof.local` | `CampaignProofDemo2026!` |
| Creator      | `creator@demo.campaignproof.local` | `CampaignProofDemo2026!` |

The creator is linked to an accepted assignment. Re-running the seed repairs the account links and refreshes both password hashes. Set `DEMO_PASSWORD` before seeding to use a different password.

These accounts are for local demonstrations and disposable preview environments only. Do not seed them into a real tenant database. If a shared demo is exposed publicly, override the password with a secret, restrict network access, and recreate the database regularly.
