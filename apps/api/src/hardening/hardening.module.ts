import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';
import { ObservabilityMiddleware } from './observability.middleware';
import { RateLimitMiddleware } from './rate-limit.middleware';
import { RateLimitService } from './rate-limit.service';

@Module({
  controllers: [MetricsController],
  providers: [
    MetricsService,
    RateLimitService,
    RateLimitMiddleware,
    ObservabilityMiddleware,
  ],
})
export class HardeningModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RateLimitMiddleware, ObservabilityMiddleware).forRoutes('*');
  }
}
