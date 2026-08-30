import { IsString, Length } from 'class-validator';

export class RedeemInvitationDto {
  @IsString()
  @Length(20, 200)
  token!: string;
}
