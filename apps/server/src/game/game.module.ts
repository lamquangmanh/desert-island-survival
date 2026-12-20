import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SessionGuard } from '../auth/session.guard';
import { SessionLookupService } from '../auth/session-lookup.service';
import { GameCommandEntity } from '../database/entities/game-command.entity';
import { IslandStateEntity } from '../database/entities/island-state.entity';
import { SessionEntity } from '../database/entities/session.entity';
import { GameController } from './game.controller';
import { GameService } from './game.service';
import { GameClock } from './game-clock';
import { PlayerPositionService } from './player-position.service';
import { MarketController } from '../market/market.controller';
import { MarketService } from '../market/market.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      GameCommandEntity,
      IslandStateEntity,
      SessionEntity,
    ]),
  ],
  controllers: [GameController, MarketController],
  providers: [
    GameService,
    GameClock,
    PlayerPositionService,
    SessionGuard,
    SessionLookupService,
    MarketService,
  ],
  exports: [GameService],
})
export class GameModule {}
