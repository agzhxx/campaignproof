export function validateProductionConfiguration(
  environment: NodeJS.ProcessEnv = process.env,
) {
  if (environment.NODE_ENV !== 'production') return;
  const required = [
    'DATABASE_URL',
    'REDIS_URL',
    'S3_ENDPOINT',
    'S3_PUBLIC_ENDPOINT',
    'S3_BUCKET',
    'S3_ACCESS_KEY_ID',
    'S3_SECRET_ACCESS_KEY',
    'SESSION_SECRET',
    'WEB_ORIGIN',
    'METRICS_TOKEN',
  ];
  const missing = required.filter((name) => !environment[name]?.trim());
  if (missing.length) {
    throw new Error(`Missing production configuration: ${missing.join(', ')}`);
  }
  if (
    environment.SESSION_SECRET === 'local-development-secret-change-me' ||
    environment.SESSION_SECRET!.length < 32
  ) {
    throw new Error(
      'SESSION_SECRET must be a unique value of at least 32 characters.',
    );
  }
  if (!environment.WEB_ORIGIN!.startsWith('https://')) {
    throw new Error('WEB_ORIGIN must use HTTPS in production.');
  }
}
