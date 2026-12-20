import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { SessionGuard } from '../auth/session.guard';
import { RealtimeService } from '../realtime/realtime.service';
import type { GameSnapshot } from './island-state';
import { GameCommandDto } from './dto/game-command.dto';
import { GameService } from './game.service';

@Controller('game')
@UseGuards(SessionGuard)
export class GameController {
  constructor(
    private readonly gameService: GameService,
    private readonly realtime: RealtimeService,
  ) {}

  @Get('state')
  getState(@Req() request: AuthenticatedRequest): Promise<GameSnapshot> {
    return this.gameService.getSnapshot(request.accountId);
  }

  @Post('command')
  async execute(
    @Req() request: AuthenticatedRequest,
    @Body() command: GameCommandDto,
  ): Promise<GameSnapshot> {
    const snapshot = await this.gameService.execute(request.accountId, command);
    this.realtime.emitToAccount(request.accountId, 'game:state', snapshot);
    return snapshot;
  }

  @Post('heartbeat')
  async heartbeat(@Req() request: AuthenticatedRequest): Promise<GameSnapshot> {
    const snapshot = await this.gameService.heartbeat(request.accountId);
    this.realtime.emitToAccount(request.accountId, 'game:state', snapshot);
    return snapshot;
  }
}
