import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export class CreatePublicationProofDto {
  @IsString()
  @Length(2, 60)
  platform!: string;

  @IsUrl({ require_protocol: true })
  @MaxLength(1000)
  publicUrl!: string;

  @IsISO8601()
  publishedAt!: string;

  @IsBoolean()
  disclosureConfirmed!: boolean;

  @IsOptional()
  @IsUrl({ require_protocol: true })
  @MaxLength(1000)
  evidenceUrl?: string;
}

export class CreateMetricSnapshotDto {
  @IsIn(['24_HOURS', '7_DAYS', '30_DAYS', 'CUSTOM'])
  checkpoint!: '24_HOURS' | '7_DAYS' | '30_DAYS' | 'CUSTOM';

  @IsISO8601()
  capturedAt!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  views?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  reach?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  likes?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  comments?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  shares?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  saves?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  clicks?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  conversions?: number;
}

export class MarkPaidDto {
  @Matches(/^\d+$/)
  amountMinor!: string;

  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @IsISO8601()
  paidAt!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
