import {
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class MarketRequestDto {
  @IsUUID()
  requestId!: string;
}

export class CreateListingDto extends MarketRequestDto {
  @IsString()
  @Matches(/^[a-z0-9_]{1,40}$/)
  item!: string;

  @IsInt()
  @Min(1)
  @Max(9999)
  quantity!: number;

  @IsInt()
  @Min(1)
  @Max(1_000_000_000)
  price!: number;

  @IsIn([1, 24, 72])
  hours!: number;
}

export class NpcSaleDto extends MarketRequestDto {
  @IsString()
  @Matches(/^[a-z0-9_]{1,40}$/)
  item!: string;

  @IsInt()
  @Min(1)
  @Max(9999)
  quantity!: number;
}
