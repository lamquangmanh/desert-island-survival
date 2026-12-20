import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountEntity } from '../database/entities/account.entity';
import { IslandStateEntity } from '../database/entities/island-state.entity';
import { SessionEntity } from '../database/entities/session.entity';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SessionGuard } from './session.guard';
import { SessionLookupService } from './session-lookup.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([AccountEntity, IslandStateEntity, SessionEntity]),
  ],
  controllers: [AuthController],
  providers: [AuthService, SessionGuard, SessionLookupService],
  exports: [SessionGuard, SessionLookupService],
})
export class AuthModule {}
