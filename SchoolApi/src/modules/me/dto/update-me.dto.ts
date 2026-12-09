import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export const PHONE_PATTERN = /^\+?[0-9][0-9\s()-]{6,19}$/;

export class UpdateMeDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

  @IsOptional()
  @Matches(PHONE_PATTERN, { message: 'phone must be a valid phone number' })
  phone?: string;

  /**
   * Required when the login email or phone changes (audit S15): a briefly
   * held session must not be able to redirect password resets to itself.
   */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  currentPassword?: string;
}
