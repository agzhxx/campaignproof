import { Injectable } from '@nestjs/common';

type Metric = { count: number; durationMs: number };

@Injectable()
export class MetricsService {
  private readonly startedAt = Date.now();
  private readonly requests = new Map<string, Metric>();

  observe(method: string, route: string, status: number, durationMs: number) {
    const key = `${method}|${route}|${status}`;
    const metric = this.requests.get(key) ?? { count: 0, durationMs: 0 };
    metric.count += 1;
    metric.durationMs += durationMs;
    this.requests.set(key, metric);
  }

  render() {
    const lines = [
      '# HELP campaignproof_process_uptime_seconds API process uptime.',
      '# TYPE campaignproof_process_uptime_seconds gauge',
      `campaignproof_process_uptime_seconds ${Math.floor((Date.now() - this.startedAt) / 1000)}`,
      '# HELP campaignproof_http_requests_total HTTP requests handled.',
      '# TYPE campaignproof_http_requests_total counter',
      '# HELP campaignproof_http_request_duration_ms_total Cumulative request duration.',
      '# TYPE campaignproof_http_request_duration_ms_total counter',
    ];
    for (const [key, metric] of this.requests) {
      const [method, route, status] = key.split('|');
      const labels = `method="${method}",route="${route}",status="${status}"`;
      lines.push(
        `campaignproof_http_requests_total{${labels}} ${metric.count}`,
      );
      lines.push(
        `campaignproof_http_request_duration_ms_total{${labels}} ${metric.durationMs.toFixed(2)}`,
      );
    }
    return `${lines.join('\n')}\n`;
  }
}

export function normalizedRoute(path: string) {
  return path
    .split('?')[0]!
    .replace(
      /\/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}(?=\/|$)/gi,
      '/:id',
    )
    .replace(/\/[A-Za-z0-9_-]{24,}(?=\/|$)/g, '/:token');
}
