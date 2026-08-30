import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { HealthController } from '../src/health/health.controller';
import { HealthService } from '../src/health/health.service';

describe('HealthController', () => {
  it('reports the API process as alive', async () => {
    const module = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [
        {
          provide: HealthService,
          useValue: { readiness: () => ({ status: 'ok', checks: [] }) },
        },
      ],
    }).compile();

    expect(module.get(HealthController).live()).toMatchObject({
      service: 'api',
      status: 'ok',
    });
  });
});
