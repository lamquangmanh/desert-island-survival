import {
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { GameAction } from '../game-action';
import { ISLAND_BOUND_X, ISLAND_BOUND_Z } from '../world-layout';
import type { CharacterGender, LandingRegion } from '../island-state';

export class GameCommandDto {
  @IsUUID()
  requestId!: string;

  @IsInt()
  @Min(0)
  @Max(2_147_483_647)
  expectedVersion!: number;

  @IsEnum(GameAction)
  action!: GameAction;

  @IsOptional()
  @IsIn(['female', 'male'])
  gender?: CharacterGender;

  @IsOptional()
  @IsIn(['north', 'south', 'east', 'west', 'center'])
  landingRegion?: LandingRegion;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9:_-]+$/)
  @MaxLength(40)
  target?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  choice?: string;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-ISLAND_BOUND_X)
  @Max(ISLAND_BOUND_X)
  x?: number;

  @IsOptional()
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-ISLAND_BOUND_Z)
  @Max(ISLAND_BOUND_Z)
  z?: number;
}
