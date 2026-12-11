import {
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

/**
 * Either the link token from the message, or the email/phone plus the
 * 6-digit code from the same message.
 */
export class ResetPasswordDto {
  @ValidateIf((o: ResetPasswordDto) => o.code == null)
  @IsString()
  @MinLength(20)
  @MaxLength(200)
  token?: string;

  @ValidateIf((o: ResetPasswordDto) => o.token == null)
  @IsString()
  @MinLength(3)
  @MaxLength(254)
  identifier?: string;

  @ValidateIf((o: ResetPasswordDto) => o.token == null)
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code from the message' })
  code?: string;

  @IsString()
  @MaxLength(128)
  newPassword!: string;
}
