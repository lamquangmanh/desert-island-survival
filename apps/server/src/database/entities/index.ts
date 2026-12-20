import { AccountBlockEntity } from './account-block.entity';
import { AccountMuteEntity } from './account-mute.entity';
import { AccountEntity } from './account.entity';
import { AuditEventEntity } from './audit-event.entity';
import { ChatMessageEntity } from './chat-message.entity';
import { FriendshipEntity } from './friendship.entity';
import { GameCommandEntity } from './game-command.entity';
import { IslandStateEntity } from './island-state.entity';
import { ReportEntity } from './report.entity';
import { SessionEntity } from './session.entity';
import { MarketListingEntity } from './market-listing.entity';
import { MarketOperationEntity } from './market-operation.entity';

export const DATABASE_ENTITIES = [
  AccountEntity,
  SessionEntity,
  IslandStateEntity,
  GameCommandEntity,
  FriendshipEntity,
  AccountBlockEntity,
  AccountMuteEntity,
  ChatMessageEntity,
  ReportEntity,
  AuditEventEntity,
  MarketListingEntity,
  MarketOperationEntity,
];
