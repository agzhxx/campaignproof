DROP INDEX "creators_user_id_key";
CREATE UNIQUE INDEX "creators_organisation_id_user_id_key" ON "creators"("organisation_id", "user_id");
