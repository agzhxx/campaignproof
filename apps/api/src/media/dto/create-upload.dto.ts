import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class CreateUploadDto {
  @ApiProperty({ example: 'launch-reel.mp4' })
  @IsString()
  @Length(1, 255)
  filename!: string;

  @ApiProperty({ example: 'video/mp4' })
  @IsString()
  @Length(1, 160)
  mimeType!: string;

  @ApiProperty({ example: 10485760 })
  @IsInt()
  @Min(1)
  @Max(500 * 1024 * 1024)
  sizeBytes!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 5000)
  caption?: string;
}
