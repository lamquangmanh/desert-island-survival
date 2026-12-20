import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import { DATABASE_ENTITIES } from './database/entities';
import { AuthModule } from './auth/auth.module';
import { GameModule } from './game/game.module';
import { RealtimeModule } from './realtime/realtime.module';
import { SocialModule } from './social/social.module';
import { AppController } from './app.controller';
import { DatabaseHealthService } from './database-health.service';
import { HttpThrottlerGuard } from './http-throttler.guard';
import { validateRuntimeConfig } from './config/runtime-config';
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';

loadEnv({
  path: resolve(__dirname, '..', '.env'),
  quiet: true,
});

validateRuntimeConfig({
  NODE_ENV: process.env.NODE_ENV,
  DATABASE_URL: process.env.DATABASE_URL,
  TEST_DATABASE_URL: process.env.TEST_DATABASE_URL,
  PORT: process.env.PORT,
  API_RATE_LIMIT_PER_MINUTE: process.env.API_RATE_LIMIT_PER_MINUTE,
});

const configModule = ConfigModule.forRoot({
  isGlobal: true,
  envFilePath: resolve(__dirname, '..', '.env'),
  ignoreEnvFile: process.env.NODE_ENV === 'test',
});

// Tests only ever connect to the dedicated TEST_DATABASE_URL, never DATABASE_URL.
const databaseUrl =
  process.env.NODE_ENV === 'test'
    ? process.env.TEST_DATABASE_URL?.trim()
    : process.env.DATABASE_URL?.trim();
const databaseModules = databaseUrl
  ? [
      TypeOrmModule.forRoot({
        type: 'postgres',
        url: databaseUrl,
        entities: DATABASE_ENTITIES,
        migrations: [__dirname + '/database/migrations/*{.js}'],
        synchronize: false,
        migrationsRun: false,
        retryAttempts: 1,
        retryDelay: 1000,
      }),
    ]
  : [];
const gameplayModules = databaseUrl
  ? [RealtimeModule, AuthModule, GameModule, SocialModule]
  : [];

@Module({
  imports: [
    configModule,
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: Number(process.env.API_RATE_LIMIT_PER_MINUTE ?? 120),
      },
    ]),
    ...databaseModules,
    ...gameplayModules,
  ],
  controllers: [AppController],
  providers: [
    DatabaseHealthService,
    { provide: APP_GUARD, useClass: HttpThrottlerGuard },
  ],
})
export class AppModule {}
