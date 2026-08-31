CREATE TYPE "FindingSource" AS ENUM ('RULE_ENGINE', 'TRANSCRIPT', 'SEMANTIC_REVIEW');
CREATE TYPE "FindingSeverity" AS ENUM ('INFO', 'WARNING', 'ERROR');
CREATE TYPE "FindingReviewStatus" AS ENUM ('OPEN', 'ACCEPTED', 'DISMISSED');

CREATE TABLE "automated_findings" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "requirement_id" UUID,
    "source" "FindingSource" NOT NULL DEFAULT 'RULE_ENGINE',
    "severity" "FindingSeverity" NOT NULL,
    "code" VARCHAR(100) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "explanation" VARCHAR(2000) NOT NULL,
    "evidence_text" VARCHAR(2000),
    "evidence_start_ms" INTEGER,
    "evidence_end_ms" INTEGER,
    "confidence" DOUBLE PRECISION,
    "review_status" "FindingReviewStatus" NOT NULL DEFAULT 'OPEN',
    "reviewed_by_user_id" UUID,
    "review_reason" VARCHAR(1000),
    "provider_metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "automated_findings_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "automated_findings_version_id_severity_created_at_idx"
ON "automated_findings"("version_id", "severity", "created_at");
CREATE INDEX "automated_findings_organisation_id_review_status_created_at_idx"
ON "automated_findings"("organisation_id", "review_status", "created_at" DESC);

ALTER TABLE "automated_findings" ADD CONSTRAINT "automated_findings_organisation_id_fkey"
FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "automated_findings" ADD CONSTRAINT "automated_findings_version_id_fkey"
FOREIGN KEY ("version_id") REFERENCES "deliverable_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "automated_findings" ADD CONSTRAINT "automated_findings_requirement_id_fkey"
FOREIGN KEY ("requirement_id") REFERENCES "campaign_requirements"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "automated_findings" ADD CONSTRAINT "automated_findings_reviewed_by_user_id_fkey"
FOREIGN KEY ("reviewed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
