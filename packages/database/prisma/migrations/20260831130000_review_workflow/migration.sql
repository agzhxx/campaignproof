CREATE TYPE "ReviewStage" AS ENUM ('AGENCY', 'BRAND');
CREATE TYPE "ReviewDecision" AS ENUM ('APPROVED', 'REVISION_REQUESTED');

CREATE TABLE "review_comments" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "author_user_id" UUID NOT NULL,
    "body" VARCHAR(2000) NOT NULL,
    "timestamp_ms" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "review_comments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "brand_review_links" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "reviewer_name" VARCHAR(160),
    "reviewer_email" VARCHAR(320),
    "created_by_user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "brand_review_links_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "review_approvals" (
    "id" UUID NOT NULL,
    "organisation_id" UUID NOT NULL,
    "version_id" UUID NOT NULL,
    "stage" "ReviewStage" NOT NULL,
    "decision" "ReviewDecision" NOT NULL,
    "reason" VARCHAR(2000),
    "decided_by_user_id" UUID,
    "brand_review_link_id" UUID,
    "reviewer_name" VARCHAR(160),
    "reviewer_email" VARCHAR(320),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "review_approvals_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "brand_review_links_token_hash_key" ON "brand_review_links"("token_hash");
CREATE INDEX "review_comments_version_id_created_at_idx" ON "review_comments"("version_id", "created_at");
CREATE INDEX "review_comments_organisation_id_created_at_idx" ON "review_comments"("organisation_id", "created_at" DESC);
CREATE INDEX "review_approvals_version_id_stage_created_at_idx" ON "review_approvals"("version_id", "stage", "created_at");
CREATE INDEX "review_approvals_organisation_id_created_at_idx" ON "review_approvals"("organisation_id", "created_at" DESC);
CREATE INDEX "brand_review_links_version_id_expires_at_idx" ON "brand_review_links"("version_id", "expires_at");
CREATE INDEX "brand_review_links_organisation_id_created_at_idx" ON "brand_review_links"("organisation_id", "created_at" DESC);

ALTER TABLE "review_comments" ADD CONSTRAINT "review_comments_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "review_comments" ADD CONSTRAINT "review_comments_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "deliverable_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "review_comments" ADD CONSTRAINT "review_comments_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "brand_review_links" ADD CONSTRAINT "brand_review_links_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "brand_review_links" ADD CONSTRAINT "brand_review_links_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "deliverable_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "brand_review_links" ADD CONSTRAINT "brand_review_links_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "review_approvals" ADD CONSTRAINT "review_approvals_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "review_approvals" ADD CONSTRAINT "review_approvals_version_id_fkey" FOREIGN KEY ("version_id") REFERENCES "deliverable_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "review_approvals" ADD CONSTRAINT "review_approvals_decided_by_user_id_fkey" FOREIGN KEY ("decided_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "review_approvals" ADD CONSTRAINT "review_approvals_brand_review_link_id_fkey" FOREIGN KEY ("brand_review_link_id") REFERENCES "brand_review_links"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
