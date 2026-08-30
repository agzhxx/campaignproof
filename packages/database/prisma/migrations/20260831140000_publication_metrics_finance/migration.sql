CREATE TYPE "MetricCheckpoint" AS ENUM ('24_HOURS', '7_DAYS', '30_DAYS', 'CUSTOM');
CREATE TYPE "LedgerEntryType" AS ENUM ('FEE', 'COMMISSION', 'BONUS', 'DEDUCTION', 'PAYMENT');

CREATE TABLE "publication_proofs" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "deliverable_id" UUID NOT NULL,
    "approved_version_id" UUID NOT NULL,
    "submitted_by_user_id" UUID NOT NULL,
    "platform" VARCHAR(60) NOT NULL,
    "public_url" VARCHAR(1000) NOT NULL,
    "published_at" TIMESTAMPTZ(3) NOT NULL,
    "disclosure_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "evidence_url" VARCHAR(1000),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "publication_proofs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "metric_snapshots" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "publication_proof_id" UUID NOT NULL,
    "reported_by_user_id" UUID NOT NULL,
    "checkpoint" "MetricCheckpoint" NOT NULL,
    "captured_at" TIMESTAMPTZ(3) NOT NULL,
    "views" BIGINT,
    "reach" BIGINT,
    "likes" BIGINT,
    "comments" BIGINT,
    "shares" BIGINT,
    "saves" BIGINT,
    "clicks" BIGINT,
    "conversions" BIGINT,
    "engagement_count" BIGINT NOT NULL DEFAULT 0,
    "engagement_rate_bps" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "metric_snapshots_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "metric_snapshots_nonnegative_check" CHECK (
      "views" >= 0 AND "reach" >= 0 AND "likes" >= 0 AND
      "comments" >= 0 AND "shares" >= 0 AND "saves" >= 0 AND
      "clicks" >= 0 AND "conversions" >= 0 AND "engagement_count" >= 0
    )
);

CREATE TABLE "ledger_entries" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "type" "LedgerEntryType" NOT NULL,
    "amount_minor" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "effective_at" TIMESTAMPTZ(3) NOT NULL,
    "reference" VARCHAR(200),
    "note" VARCHAR(1000),
    "idempotency_key" VARCHAR(200),
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ledger_entries_sign_check" CHECK (
      ("type" IN ('FEE', 'BONUS') AND "amount_minor" >= 0) OR
      ("type" IN ('COMMISSION', 'DEDUCTION', 'PAYMENT') AND "amount_minor" < 0)
    )
);

CREATE UNIQUE INDEX "publication_proofs_deliverable_id_key" ON "publication_proofs"("deliverable_id");
CREATE INDEX "publication_proofs_organisation_id_created_at_idx" ON "publication_proofs"("organisation_id", "created_at" DESC);
CREATE INDEX "publication_proofs_approved_version_id_idx" ON "publication_proofs"("approved_version_id");
CREATE UNIQUE INDEX "metric_snapshots_publication_proof_id_checkpoint_key" ON "metric_snapshots"("publication_proof_id", "checkpoint");
CREATE INDEX "metric_snapshots_organisation_id_captured_at_idx" ON "metric_snapshots"("organisation_id", "captured_at" DESC);
CREATE UNIQUE INDEX "ledger_entries_organisation_id_idempotency_key_key" ON "ledger_entries"("organisation_id", "idempotency_key");
CREATE INDEX "ledger_entries_assignment_id_created_at_idx" ON "ledger_entries"("assignment_id", "created_at");
CREATE INDEX "ledger_entries_organisation_id_type_created_at_idx" ON "ledger_entries"("organisation_id", "type", "created_at" DESC);

ALTER TABLE "publication_proofs" ADD CONSTRAINT "publication_proofs_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "publication_proofs" ADD CONSTRAINT "publication_proofs_deliverable_id_fkey" FOREIGN KEY ("deliverable_id") REFERENCES "deliverables"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "publication_proofs" ADD CONSTRAINT "publication_proofs_approved_version_id_fkey" FOREIGN KEY ("approved_version_id") REFERENCES "deliverable_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "publication_proofs" ADD CONSTRAINT "publication_proofs_submitted_by_user_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "metric_snapshots" ADD CONSTRAINT "metric_snapshots_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "metric_snapshots" ADD CONSTRAINT "metric_snapshots_publication_proof_id_fkey" FOREIGN KEY ("publication_proof_id") REFERENCES "publication_proofs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "metric_snapshots" ADD CONSTRAINT "metric_snapshots_reported_by_user_id_fkey" FOREIGN KEY ("reported_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
