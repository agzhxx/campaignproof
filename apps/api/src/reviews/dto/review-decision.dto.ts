import { ReviewDecision } from '@campaignproof/database';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ReviewDecisionDto {
  @IsEnum(ReviewDecision)
  decision!: ReviewDecision;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason?: string;
}

export class CreateBrandReviewLinkDto {
  @IsOptional()
  @IsString()
  @MaxLength(160)
  reviewerName?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  reviewerEmail?: string;

  @IsOptional()
  expiresAt?: string;
}
