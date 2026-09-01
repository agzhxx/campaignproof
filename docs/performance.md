# Performance profile

The repository includes a dependency-free HTTP profiler for repeatable baseline checks:

```bash
PROFILE_URL=http://127.0.0.1:3001/api/health/live \
PROFILE_REQUESTS=500 PROFILE_CONCURRENCY=20 \
node scripts/profile-api.mjs
```

Record the machine, commit, runtime mode, endpoint, request count, concurrency, failures, throughput, and p50/p95/p99 latency. The liveness endpoint isolates HTTP/framework overhead; repeat against authenticated list endpoints with representative tenant data before setting production SLOs. Results from a laptop are development baselines, not production capacity claims.

Phase 8 target gates are zero failed requests, a successful optimized build, bounded metrics labels, direct-to-object-storage uploads, paginated/limited list queries where data can grow, and no synchronous paid-provider calls on request paths.

## Phase 8 baseline

Measured 2026-09-01 on the ARM64 macOS development machine using the production API container, Node.js 22, Docker Desktop, and commit candidate for Phase 8. The target was the liveness endpoint with 500 requests at concurrency 20.

| Failures | Requests/second |      p50 |      p95 |      p99 |
| -------: | --------------: | -------: | -------: | -------: |
|        0 |         1,309.8 | 11.65 ms | 26.21 ms | 65.69 ms |

The production smoke test passed the web, API liveness, and PostgreSQL/Redis/object-storage readiness checks in the same run. This result is a local regression baseline and must not be interpreted as hosted production capacity.
