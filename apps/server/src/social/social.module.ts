import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SessionGuard } from '../auth/session.guard';
import { SessionLookupService } from '../auth/session-lookup.service';
import { AccountBlockEntity } from '../database/entities/account-block.entity';
import { AccountMuteEntity } from '../database/entities/account-mute.entity';
import { AccountEntity } from '../database/entities/account.entity';
import { AuditEventEntity } from '../database/entities/audit-event.entity';
import { ChatMessageEntity } from '../database/entities/chat-message.entity';
import { FriendshipEntity } from '../database/entities/friendship.entity';
import { ReportEntity } from '../database/entities/report.entity';
import { SessionEntity } from '../database/entities/session.entity';
import { GameClock } from '../game/game-clock';
import { GameModule } from '../game/game.module';
import { AuditService } from './audit.service';
import { ChatRateLimiter } from './chat-rate-limiter';
import { ModerationService } from './moderation.service';
import { RealtimeGateway } from './realtime.gateway';
import { SocialController } from './social.controller';
import { SocialService } from './social.service';

@Module({
  imports: [
    GameModule,
    TypeOrmModule.forFeature([
      AccountEntity,
      SessionEntity,
      FriendshipEntity,
      AccountBlockEntity,
      AccountMuteEntity,
      ChatMessageEntity,
      ReportEntity,
      AuditEventEntity,
    ]),
  ],
  controllers: [SocialController],
  providers: [
    SocialService,
    ModerationService,
    ChatRateLimiter,
    AuditService,
    GameClock,
    RealtimeGateway,
    SessionGuard,
    SessionLookupService,
  ],
})
export class SocialModule {}
