import { IsOptional, IsString, Length, MaxLength } from 'class-validator';

export class CreateOrganisationDto {
  @IsString()
  @Length(2, 160)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;
}
