import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { SessionGuard } from '../auth/session.guard';
import { FriendRequestDto, ReportDto } from './dto/social.dto';
import {
  SocialService,
  type ChatMessageView,
  type SocialOverview,
} from './social.service';

@Controller('social')
@UseGuards(SessionGuard)
export class SocialController {
  constructor(private readonly social: SocialService) {}

  @Get('overview')
  overview(@Req() request: AuthenticatedRequest): Promise<SocialOverview> {
    return this.social.overview(request.accountId);
  }

  @Post('friends/requests')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  requestFriend(
    @Req() request: AuthenticatedRequest,
    @Body() body: FriendRequestDto,
  ): Promise<SocialOverview> {
    return this.social.requestFriend(request.accountId, body.username);
  }

  @Post('friends/:accountId/accept')
  acceptFriend(
    @Req() request: AuthenticatedRequest,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<SocialOverview> {
    return this.social.acceptFriend(request.accountId, accountId);
  }

  @Delete('friends/:accountId')
  removeFriend(
    @Req() request: AuthenticatedRequest,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<SocialOverview> {
    return this.social.removeFriend(request.accountId, accountId);
  }

  @Post('blocks/:accountId')
  block(
    @Req() request: AuthenticatedRequest,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<SocialOverview> {
    return this.social.block(request.accountId, accountId);
  }

  @Delete('blocks/:accountId')
  unblock(
    @Req() request: AuthenticatedRequest,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<SocialOverview> {
    return this.social.unblock(request.accountId, accountId);
  }

  @Post('mutes/:accountId')
  mute(
    @Req() request: AuthenticatedRequest,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<SocialOverview> {
    return this.social.mute(request.accountId, accountId);
  }

  @Delete('mutes/:accountId')
  unmute(
    @Req() request: AuthenticatedRequest,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<SocialOverview> {
    return this.social.unmute(request.accountId, accountId);
  }

  @Post('reports')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  report(
    @Req() request: AuthenticatedRequest,
    @Body() body: ReportDto,
  ): Promise<{ reportId: string; messageHidden: boolean }> {
    return this.social.report(request.accountId, body);
  }

  @Get('chat/world')
  worldHistory(
    @Req() request: AuthenticatedRequest,
  ): Promise<ChatMessageView[]> {
    return this.social.worldHistory(request.accountId);
  }

  @Get('chat/direct/:accountId')
  directHistory(
    @Req() request: AuthenticatedRequest,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<ChatMessageView[]> {
    return this.social.directHistory(request.accountId, accountId);
  }
}
