import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class CredentialsDto {
  @IsString()
  @Matches(/^[a-zA-Z0-9_]{3,24}$/)
  username!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}

export class RegisterDto extends CredentialsDto {
  @IsString()
  @MinLength(2)
  @MaxLength(32)
  @Matches(/^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._'-]*$/u)
  characterName!: string;
}
