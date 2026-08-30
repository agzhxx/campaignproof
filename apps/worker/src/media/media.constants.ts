export const MEDIA_QUEUE = 'media';
export const PROCESS_MEDIA_JOB = 'process-original';

export interface ProcessMediaJobPayload {
  schemaVersion: 1;
  fileAssetId: string;
  organisationId: string;
}
