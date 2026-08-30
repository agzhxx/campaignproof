ALTER TABLE "users" ADD COLUMN "display_name" VARCHAR(120) NOT NULL DEFAULT 'CampaignProof user';
ALTER TABLE "users" ALTER COLUMN "display_name" DROP DEFAULT;
