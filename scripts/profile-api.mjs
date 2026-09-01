const target =
  process.env.PROFILE_URL ?? 'http://127.0.0.1:3001/api/health/live';
const requests = Number(process.env.PROFILE_REQUESTS ?? 500);
const concurrency = Number(process.env.PROFILE_CONCURRENCY ?? 20);
const durations = [];
let next = 0;
let failures = 0;

async function runner() {
  while (next < requests) {
    next += 1;
    const started = performance.now();
    try {
      const response = await fetch(target);
      if (!response.ok) failures += 1;
    } catch {
      failures += 1;
    } finally {
      durations.push(performance.now() - started);
    }
  }
}

const started = performance.now();
await Promise.all(Array.from({ length: concurrency }, () => runner()));
const elapsedMs = performance.now() - started;
durations.sort((a, b) => a - b);
const percentile = (value) =>
  durations[
    Math.min(durations.length - 1, Math.floor(durations.length * value))
  ];

console.log(
  JSON.stringify(
    {
      target,
      requests,
      concurrency,
      failures,
      requestsPerSecond: Number((requests / (elapsedMs / 1000)).toFixed(1)),
      latencyMs: {
        p50: Number(percentile(0.5).toFixed(2)),
        p95: Number(percentile(0.95).toFixed(2)),
        p99: Number(percentile(0.99).toFixed(2)),
      },
    },
    null,
    2,
  ),
);
if (failures) process.exitCode = 1;
