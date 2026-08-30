import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CreatorPortalController } from './creator-portal.controller';
import { CreatorPortalService } from './creator-portal.service';

@Module({
  imports: [AuthModule],
  controllers: [CreatorPortalController],
  providers: [CreatorPortalService],
})
export class CreatorPortalModule {}
