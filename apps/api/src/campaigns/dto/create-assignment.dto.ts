import { Type } from 'class-transformer';
import {
  IsArray,
  IsISO8601,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

class DeliverableDto {
  @IsString()
  @Length(2, 160)
  title!: string;

  @IsString()
  @Length(2, 60)
  format!: string;

  @IsOptional()
  @IsISO8601()
  dueAt?: string;
}

export class CreateAssignmentDto {
  @IsUUID()
  creatorId!: string;

  @IsOptional()
  @IsISO8601()
  deadlineAt?: string;

  @Matches(/^\d+$/)
  feeMinor!: string;

  @Matches(/^[A-Z]{3}$/)
  currency!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(20)
  revisionAllowance?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2_000)
  notes?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DeliverableDto)
  deliverables!: DeliverableDto[];
}
