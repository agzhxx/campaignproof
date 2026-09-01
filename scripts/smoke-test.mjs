const webUrl = process.env.SMOKE_WEB_URL ?? 'http://127.0.0.1:3000';
const apiUrl = process.env.SMOKE_API_URL ?? 'http://127.0.0.1:3001';
const timeoutMs = Number(process.env.SMOKE_TIMEOUT_MS ?? 10_000);

const checks = [
  [
    'web',
    webUrl,
    (response, body) => response.ok && body.includes('CampaignProof'),
  ],
  ['api-live', `${apiUrl}/api/health/live`, (response) => response.ok],
  ['api-ready', `${apiUrl}/api/health/ready`, (response) => response.ok],
];

let failed = false;
for (const [name, url, accept] of checks) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await response.text();
    if (!accept(response, body))
      throw new Error(`HTTP ${response.status}: ${body.slice(0, 200)}`);
    console.log(JSON.stringify({ check: name, status: 'ok', url }));
  } catch (error) {
    failed = true;
    console.error(
      JSON.stringify({
        check: name,
        status: 'error',
        url,
        error: String(error),
      }),
    );
  }
}
if (failed) process.exitCode = 1;
