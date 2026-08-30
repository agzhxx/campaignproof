import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SessionGuard } from './session.guard';
import { SessionTokenService } from './session-token.service';
import { TenantAccessService } from './tenant-access.service';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionGuard,
    SessionTokenService,
    TenantAccessService,
  ],
  exports: [SessionGuard, SessionTokenService, TenantAccessService],
})
export class AuthModule {}
