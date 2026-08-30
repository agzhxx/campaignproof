import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { RequirementKind, RequirementType } from '@campaignproof/database';

class CampaignRequirementDto {
  @IsEnum(RequirementKind)
  kind!: RequirementKind;

  @IsEnum(RequirementType)
  type!: RequirementType;

  @IsString()
  @Length(1, 500)
  value!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1_000)
  description?: string;
}

export class CreateCampaignDto {
  @IsUUID()
  brandId!: string;

  @IsString()
  @Length(2, 180)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4_000)
  objective?: string;

  @IsOptional()
  @IsISO8601()
  startsAt?: string;

  @IsOptional()
  @IsISO8601()
  endsAt?: string;

  @IsOptional()
  @Matches(/^\d+$/)
  budgetMinor?: string;

  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @IsOptional()
  @IsBoolean()
  brandReviewNeeded?: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CampaignRequirementDto)
  requirements!: CampaignRequirementDto[];
}
