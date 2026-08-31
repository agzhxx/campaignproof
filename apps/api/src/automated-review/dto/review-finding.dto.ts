import { FindingReviewStatus } from '@campaignproof/database';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class ReviewFindingDto {
  @IsEnum(FindingReviewStatus)
  status!: FindingReviewStatus;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}
