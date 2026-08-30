import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { MembershipRole } from '@campaignproof/database';
import { TenantAccessService } from '../auth/tenant-access.service';
import { DatabaseService } from '../database/database.service';
import type { CreateBrandDto } from './dto/create-brand.dto';
import type { CreateCreatorDto } from './dto/create-creator.dto';
import type { UpdateBrandDto } from './dto/update-brand.dto';
import type { UpdateCreatorDto } from './dto/update-creator.dto';

const managerRoles = [MembershipRole.OWNER, MembershipRole.MANAGER];

@Injectable()
export class CrmService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(TenantAccessService)
    private readonly access: TenantAccessService,
  ) {}

  async listCreators(userId: string, organisationId: string, search?: string) {
    await this.access.requireMembership(userId, organisationId);
    return this.database.creator.findMany({
      where: {
        organisationId,
        archivedAt: null,
        ...(search
          ? {
              OR: [
                {
                  displayName: {
                    contains: search,
                    mode: 'insensitive' as const,
                  },
                },
                { email: { contains: search, mode: 'insensitive' as const } },
              ],
            }
          : {}),
      },
      include: { socialAccounts: true },
      orderBy: { displayName: 'asc' },
    });
  }

  async createCreator(
    userId: string,
    organisationId: string,
    requestId: string,
    input: CreateCreatorDto,
  ) {
    await this.access.requireMembership(userId, organisationId, managerRoles);
    return this.database.$transaction(async (transaction) => {
      const creator = await transaction.creator.create({
        data: {
          organisationId,
          displayName: input.displayName.trim(),
          email: input.email?.trim().toLowerCase(),
          phone: input.phone?.trim(),
          notes: input.notes?.trim(),
          socialAccounts: input.socialAccounts?.length
            ? {
                create: input.socialAccounts.map((account) => ({
                  platform: account.platform.trim().toUpperCase(),
                  handle: account.handle.trim(),
                  url: account.url,
                })),
              }
            : undefined,
        },
        include: { socialAccounts: true },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId,
          actorUserId: userId,
          action: 'creator.created',
          entityType: 'creator',
          entityId: creator.id,
          requestId,
        },
      });
      return creator;
    });
  }

  async getCreator(userId: string, organisationId: string, creatorId: string) {
    await this.access.requireMembership(userId, organisationId);
    const creator = await this.database.creator.findFirst({
      where: { id: creatorId, organisationId },
      include: { socialAccounts: true },
    });
    if (!creator) this.notFound('Creator');
    return creator;
  }

  async updateCreator(
    userId: string,
    organisationId: string,
    creatorId: string,
    input: UpdateCreatorDto,
  ) {
    await this.access.requireMembership(userId, organisationId, managerRoles);
    await this.getCreator(userId, organisationId, creatorId);
    return this.database.creator.update({
      where: { id: creatorId },
      data: {
        displayName: input.displayName?.trim(),
        email: input.email?.trim().toLowerCase(),
        phone: input.phone?.trim(),
        notes: input.notes?.trim(),
      },
      include: { socialAccounts: true },
    });
  }

  async archiveCreator(
    userId: string,
    organisationId: string,
    creatorId: string,
  ) {
    await this.access.requireMembership(userId, organisationId, managerRoles);
    const result = await this.database.creator.updateMany({
      where: { id: creatorId, organisationId, archivedAt: null },
      data: { archivedAt: new Date() },
    });
    if (!result.count) this.notFound('Creator');
  }

  async listBrands(userId: string, organisationId: string, search?: string) {
    await this.access.requireMembership(userId, organisationId);
    return this.database.brand.findMany({
      where: {
        organisationId,
        archivedAt: null,
        ...(search ? { name: { contains: search, mode: 'insensitive' } } : {}),
      },
      orderBy: { name: 'asc' },
    });
  }

  async createBrand(
    userId: string,
    organisationId: string,
    requestId: string,
    input: CreateBrandDto,
  ) {
    await this.access.requireMembership(userId, organisationId, managerRoles);
    return this.database.$transaction(async (transaction) => {
      const brand = await transaction.brand.create({
        data: {
          organisationId,
          name: input.name.trim(),
          contactName: input.contactName?.trim(),
          contactEmail: input.contactEmail?.trim().toLowerCase(),
        },
      });
      await transaction.auditEvent.create({
        data: {
          organisationId,
          actorUserId: userId,
          action: 'brand.created',
          entityType: 'brand',
          entityId: brand.id,
          requestId,
        },
      });
      return brand;
    });
  }

  async getBrand(userId: string, organisationId: string, brandId: string) {
    await this.access.requireMembership(userId, organisationId);
    const brand = await this.database.brand.findFirst({
      where: { id: brandId, organisationId },
    });
    if (!brand) this.notFound('Brand');
    return brand;
  }

  async updateBrand(
    userId: string,
    organisationId: string,
    brandId: string,
    input: UpdateBrandDto,
  ) {
    await this.access.requireMembership(userId, organisationId, managerRoles);
    await this.getBrand(userId, organisationId, brandId);
    return this.database.brand.update({
      where: { id: brandId },
      data: {
        name: input.name?.trim(),
        contactName: input.contactName?.trim(),
        contactEmail: input.contactEmail?.trim().toLowerCase(),
      },
    });
  }

  async archiveBrand(userId: string, organisationId: string, brandId: string) {
    await this.access.requireMembership(userId, organisationId, managerRoles);
    const result = await this.database.brand.updateMany({
      where: { id: brandId, organisationId, archivedAt: null },
      data: { archivedAt: new Date() },
    });
    if (!result.count) this.notFound('Brand');
  }

  private notFound(entity: string): never {
    throw new NotFoundException({
      code: `${entity.toUpperCase()}_NOT_FOUND`,
      message: `${entity} was not found.`,
    });
  }
}
