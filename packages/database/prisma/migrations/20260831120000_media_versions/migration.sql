CREATE TYPE "FileProcessingStatus" AS ENUM (
  'PENDING_UPLOAD', 'UPLOADED', 'QUEUED', 'PROCESSING', 'READY', 'FAILED'
);

CREATE TYPE "FilePurpose" AS ENUM (
  'DELIVERABLE_ORIGINAL', 'DELIVERABLE_PREVIEW'
);

CREATE TABLE "deliverable_versions" (
  "id" UUID NOT NULL,
  "organisation_id" UUID NOT NULL,
  "deliverable_id" UUID NOT NULL,
  "version_number" INTEGER NOT NULL,
  "caption" TEXT,
  "submitted_by_id" UUID NOT NULL,
  "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "deliverable_versions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "file_assets" (
  "id" UUID NOT NULL,
  "organisation_id" UUID NOT NULL,
  "deliverable_id" UUID NOT NULL,
  "deliverable_version_id" UUID,
  "uploaded_by_id" UUID NOT NULL,
  "purpose" "FilePurpose" NOT NULL DEFAULT 'DELIVERABLE_ORIGINAL',
  "bucket" VARCHAR(120) NOT NULL,
  "storage_key" VARCHAR(700) NOT NULL,
  "preview_storage_key" VARCHAR(700),
  "original_filename" VARCHAR(255) NOT NULL,
  "declared_mime_type" VARCHAR(160) NOT NULL,
  "detected_mime_type" VARCHAR(160),
  "size_bytes" BIGINT NOT NULL,
  "actual_size_bytes" BIGINT,
  "checksum" VARCHAR(128),
  "processing_status" "FileProcessingStatus" NOT NULL DEFAULT 'PENDING_UPLOAD',
  "processing_progress" INTEGER NOT NULL DEFAULT 0,
  "processing_error" TEXT,
  "metadata" JSONB,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "file_assets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "file_assets_size_positive" CHECK ("size_bytes" > 0),
  CONSTRAINT "file_assets_progress_range" CHECK ("processing_progress" BETWEEN 0 AND 100)
);

CREATE UNIQUE INDEX "deliverable_versions_deliverable_id_version_number_key"
  ON "deliverable_versions"("deliverable_id", "version_number");
CREATE INDEX "deliverable_versions_organisation_id_submitted_at_idx"
  ON "deliverable_versions"("organisation_id", "submitted_at" DESC);
CREATE UNIQUE INDEX "file_assets_deliverable_version_id_key"
  ON "file_assets"("deliverable_version_id");
CREATE UNIQUE INDEX "file_assets_storage_key_key" ON "file_assets"("storage_key");
CREATE INDEX "file_assets_organisation_id_processing_status_created_at_idx"
  ON "file_assets"("organisation_id", "processing_status", "created_at");
CREATE INDEX "file_assets_deliverable_id_created_at_idx"
  ON "file_assets"("deliverable_id", "created_at" DESC);

ALTER TABLE "deliverable_versions" ADD CONSTRAINT "deliverable_versions_organisation_id_fkey"
  FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "deliverable_versions" ADD CONSTRAINT "deliverable_versions_deliverable_id_fkey"
  FOREIGN KEY ("deliverable_id") REFERENCES "deliverables"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "deliverable_versions" ADD CONSTRAINT "deliverable_versions_submitted_by_id_fkey"
  FOREIGN KEY ("submitted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "file_assets" ADD CONSTRAINT "file_assets_organisation_id_fkey"
  FOREIGN KEY ("organisation_id") REFERENCES "organisations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "file_assets" ADD CONSTRAINT "file_assets_deliverable_id_fkey"
  FOREIGN KEY ("deliverable_id") REFERENCES "deliverables"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "file_assets" ADD CONSTRAINT "file_assets_deliverable_version_id_fkey"
  FOREIGN KEY ("deliverable_version_id") REFERENCES "deliverable_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "file_assets" ADD CONSTRAINT "file_assets_uploaded_by_id_fkey"
  FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
