import {
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { DatabaseService } from '../database/database.service';
import { SESSION_DURATION_MS } from './auth.constants';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';
import { SessionTokenService } from './session-token.service';

@Injectable()
export class AuthService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(SessionTokenService)
    private readonly sessionTokens: SessionTokenService,
  ) {}

  async register(input: RegisterDto) {
    const existing = await this.database.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_REGISTERED',
        message: 'An account already exists for this email address.',
      });
    }

    const passwordHash = await hash(input.password, {
      algorithm: 2,
      memoryCost: 19_456,
      timeCost: 2,
      outputLen: 32,
      parallelism: 1,
    });
    const user = await this.database.user.create({
      data: {
        email: input.email,
        displayName: input.displayName.trim(),
        passwordHash,
      },
    });

    return this.createSession(user.id, {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      memberships: [],
    });
  }

  async login(input: LoginDto) {
    const user = await this.database.user.findUnique({
      where: { email: input.email },
      include: {
        memberships: {
          where: { archivedAt: null },
          select: { organisationId: true, role: true },
        },
      },
    });
    const passwordMatches = user
      ? await verify(user.passwordHash, input.password)
      : false;

    if (!user || !passwordMatches) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'The email address or password is incorrect.',
      });
    }

    return this.createSession(user.id, {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      memberships: user.memberships,
    });
  }

  async logout(sessionId: string) {
    await this.database.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async logoutAll(userId: string) {
    await this.database.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async createSession<T>(userId: string, user: T) {
    const { token, tokenHash } = this.sessionTokens.create();
    const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
    await this.database.session.create({
      data: { userId, tokenHash, expiresAt },
    });

    return { token, expiresAt, user };
  }
}
