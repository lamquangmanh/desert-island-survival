import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { SessionGuard } from '../auth/session.guard';
import { CreateListingDto, MarketRequestDto, NpcSaleDto } from './market.dto';
import { MarketService } from './market.service';

@Controller('market')
@UseGuards(SessionGuard)
export class MarketController {
  constructor(private readonly market: MarketService) {}

  @Get()
  overview(@Req() request: AuthenticatedRequest) {
    return this.market.overview(request.accountId);
  }

  @Post('listings')
  create(@Req() request: AuthenticatedRequest, @Body() dto: CreateListingDto) {
    return this.market.create(request.accountId, dto);
  }

  @Post('npc-sales')
  sellNpc(@Req() request: AuthenticatedRequest, @Body() dto: NpcSaleDto) {
    return this.market.sellNpc(request.accountId, dto);
  }

  @Post('listings/:id/buy')
  buy(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MarketRequestDto,
  ) {
    return this.market.resolve(request.accountId, id, dto.requestId, 'buy');
  }

  @Post('listings/:id/cancel')
  cancel(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MarketRequestDto,
  ) {
    return this.market.resolve(request.accountId, id, dto.requestId, 'cancel');
  }
}
