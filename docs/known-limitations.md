# Known limitations

- Transcription and semantic review are provider interfaces only; deterministic caption checks are the default.
- Media processing validates stored object metadata but does not yet transcode video, extract real duration/dimensions, or scan malware.
- The Content Security Policy permits inline scripts/styles for current Next.js compatibility.
- Authentication has no MFA, password reset, breached-password check, or user-facing session/device management.
- Notifications are recorded in the outbox but do not yet have a production email delivery dispatcher.
- Brand review is link-based rather than a full brand account/portal.
- The finance ledger records readiness and payment evidence; it is not an accounting system or payment processor.
- Metrics are creator-reported and are not verified against social-platform APIs.
- Prometheus metrics are process-local. A monitoring backend must aggregate every API replica.
- Redis rate limiting falls back to a process-local limiter during Redis failure, so limits become per-instance until Redis recovers.
- Production Compose is a single-host reference deployment, not a highly available architecture.
- Backup scheduling, encryption, off-site replication, and restore drills require operator configuration.
