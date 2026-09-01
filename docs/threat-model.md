# Threat model

Reviewed: 2026-09-01. Scope: the Next.js web app, NestJS API and worker, PostgreSQL, Redis/BullMQ, S3-compatible storage, email links, and the production Compose topology.

## Assets and trust boundaries

The primary assets are user identities and sessions, tenant campaign data, unpublished creator media, approval history, publication evidence, and finance ledger entries. Untrusted inputs cross the browser/API boundary, public invitation and brand-review links cross an unauthenticated boundary, media crosses the browser/object-storage boundary, and jobs cross the API/Redis/worker boundary. The reverse proxy is trusted only for the configured proxy hop count.

## Material threats and implemented controls

| Threat                             | Current controls                                                                                                                           | Residual risk / next action                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| Cross-tenant object access         | Every business record carries an organisation ID; service-layer membership checks; creator ownership checks; expanded integration matrix   | New endpoints must include a denial test before merge                                 |
| Session theft or fixation          | Random opaque tokens, SHA-256 hashes at rest, HTTP-only/SameSite cookies, secure cookies in production, revocation and expiry              | No device/session management UI yet                                                   |
| Credential attacks                 | Argon2id passwords, generic login errors, Redis-backed authentication limits                                                               | No MFA, breached-password screening, or account lock notification yet                 |
| CSRF                               | SameSite=Lax cookies, JSON-only mutation API, strict configured CORS origin                                                                | Add explicit CSRF tokens before supporting cross-site embeds or relaxed cookies       |
| XSS and clickjacking               | React escaping, CSP, frame denial, MIME sniffing denial, restrictive permissions policy                                                    | CSP retains `unsafe-inline` for Next.js compatibility; migrate to per-request nonces  |
| Public-token guessing/replay       | Cryptographically random tokens, hashed storage, expiry, revocation, single use                                                            | A leaked unexpired link can be used by its holder                                     |
| Media abuse                        | Direct presigned uploads, declared size/type, worker HEAD validation, private bucket                                                       | No malware scanning or transcoding sandbox yet                                        |
| Queue replay/provider failure      | Versioned job payloads, idempotent media processing, findings replaced transactionally, provider failures isolated after version readiness | Dead-letter queue and operator replay UI are not implemented                          |
| Finance tampering                  | Role gates, append-only signed ledger semantics, idempotency keys, audit events                                                            | No dual approval or external payment-processor reconciliation                         |
| Sensitive data in logs             | Structured metadata-only request logs, normalized IDs/tokens, no request bodies, request IDs                                               | Exception messages from third-party libraries may require provider-specific scrubbing |
| Dependency/supply-chain compromise | Frozen pnpm lockfile, pinned runtime images, high-severity audit gate, CI build/test gates                                                 | Automated dependency updates and image vulnerability scanning remain to add           |
| Backup loss or destructive restore | PostgreSQL custom-format backups, optional object mirroring, explicit restore confirmation, documented restore drill                       | Off-site scheduling and encryption are operator responsibilities                      |

## Security invariants

- Automated findings are advisory and cannot create approvals or transition deliverables.
- Brand-review decisions require agency approval and a valid single-use token.
- Finance mutations require an owner or finance role and an idempotency key.
- Public error responses never include stack traces.
- Production startup fails when critical secrets, service endpoints, HTTPS origin, or the metrics token are missing.

Report suspected vulnerabilities privately to the repository owner; do not include real tenant data or secrets in an issue.
