import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SessionGuard } from '../auth/session.guard';
import type { CampaignProofRequest } from '../common/http/request.types';
import { CrmService } from './crm.service';
import { CreateBrandDto } from './dto/create-brand.dto';
import { CreateCreatorDto } from './dto/create-creator.dto';
import { UpdateBrandDto } from './dto/update-brand.dto';
import { UpdateCreatorDto } from './dto/update-creator.dto';

@ApiTags('crm')
@Controller('organisations/:organisationId')
@UseGuards(SessionGuard)
export class CrmController {
  constructor(@Inject(CrmService) private readonly crm: CrmService) {}

  @Get('creators')
  async creators(
    @Req() req: CampaignProofRequest,
    @Param('organisationId') orgId: string,
    @Query('search') search?: string,
  ) {
    return {
      creators: await this.crm.listCreators(req.user!.id, orgId, search),
    };
  }

  @Post('creators')
  async createCreator(
    @Req() req: CampaignProofRequest,
    @Param('organisationId') orgId: string,
    @Body() input: CreateCreatorDto,
  ) {
    return {
      creator: await this.crm.createCreator(
        req.user!.id,
        orgId,
        req.requestId,
        input,
      ),
    };
  }

  @Get('creators/:creatorId')
  async creator(
    @Req() req: CampaignProofRequest,
    @Param('organisationId') orgId: string,
    @Param('creatorId') creatorId: string,
  ) {
    return {
      creator: await this.crm.getCreator(req.user!.id, orgId, creatorId),
    };
  }

  @Patch('creators/:creatorId')
  async updateCreator(
    @Req() req: CampaignProofRequest,
    @Param('organisationId') orgId: string,
    @Param('creatorId') creatorId: string,
    @Body() input: UpdateCreatorDto,
  ) {
    return {
      creator: await this.crm.updateCreator(
        req.user!.id,
        orgId,
        creatorId,
        input,
      ),
    };
  }

  @Post('creators/:creatorId/archive')
  async archiveCreator(
    @Req() req: CampaignProofRequest,
    @Param('organisationId') orgId: string,
    @Param('creatorId') creatorId: string,
  ) {
    await this.crm.archiveCreator(req.user!.id, orgId, creatorId);
    return { archived: true };
  }

  @Get('brands')
  async brands(
    @Req() req: CampaignProofRequest,
    @Param('organisationId') orgId: string,
    @Query('search') search?: string,
  ) {
    return { brands: await this.crm.listBrands(req.user!.id, orgId, search) };
  }

  @Post('brands')
  async createBrand(
    @Req() req: CampaignProofRequest,
    @Param('organisationId') orgId: string,
    @Body() input: CreateBrandDto,
  ) {
    return {
      brand: await this.crm.createBrand(
        req.user!.id,
        orgId,
        req.requestId,
        input,
      ),
    };
  }

  @Get('brands/:brandId')
  async brand(
    @Req() req: CampaignProofRequest,
    @Param('organisationId') orgId: string,
    @Param('brandId') brandId: string,
  ) {
    return { brand: await this.crm.getBrand(req.user!.id, orgId, brandId) };
  }

  @Patch('brands/:brandId')
  async updateBrand(
    @Req() req: CampaignProofRequest,
    @Param('organisationId') orgId: string,
    @Param('brandId') brandId: string,
    @Body() input: UpdateBrandDto,
  ) {
    return {
      brand: await this.crm.updateBrand(req.user!.id, orgId, brandId, input),
    };
  }

  @Post('brands/:brandId/archive')
  async archiveBrand(
    @Req() req: CampaignProofRequest,
    @Param('organisationId') orgId: string,
    @Param('brandId') brandId: string,
  ) {
    await this.crm.archiveBrand(req.user!.id, orgId, brandId);
    return { archived: true };
  }
}
