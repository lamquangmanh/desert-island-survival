import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import type { ReportReason } from '../../database/entities/report.entity';

export class FriendRequestDto {
  @IsString()
  @Matches(/^[a-zA-Z0-9_]{3,24}$/)
  username!: string;
}

export class ReportDto {
  @IsUUID()
  accountId!: string;

  @IsOptional()
  @IsUUID()
  messageId?: string;

  @IsIn(['spam', 'harassment', 'inappropriate', 'other'])
  reason!: ReportReason;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  details?: string;
}
