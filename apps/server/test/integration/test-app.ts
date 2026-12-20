import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { DATABASE_ENTITIES } from '../../src/database/entities';
import { GameClock } from '../../src/game/game-clock';

export class ManualClock {
  constructor(private value = Date.now()) {}

  now(): number {
    return this.value;
  }

  advance(milliseconds: number): void {
    this.value += milliseconds;
  }
}

export interface TestApp {
  app: INestApplication;
  baseUrl: string;
  clock: ManualClock;
  http: () => ReturnType<typeof request>;
}

/** Applies migrations and clears rows in the dedicated *_test database only. */
export async function resetTestDatabase(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL ?? '';
  if (!new URL(url).pathname.endsWith('_test')) {
    throw new Error('Refusing to reset a database that is not *_test.');
  }
  const dataSource = new DataSource({
    type: 'postgres',
    url,
    entities: DATABASE_ENTITIES,
    migrations: [__dirname + '/../../src/database/migrations/*.ts'],
  });
  await dataSource.initialize();
  try {
    await dataSource.runMigrations();
    await dataSource.query(
      'TRUNCATE TABLE "accounts", "audit_events" RESTART IDENTITY CASCADE',
    );
  } finally {
    await dataSource.destroy();
  }
}

export async function createTestApp(): Promise<TestApp> {
  await resetTestDatabase();
  const clock = new ManualClock();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(GameClock)
    .useValue(clock)
    .compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.listen(0, '127.0.0.1');
  const server = app.getHttpServer() as Server;
  const { port } = server.address() as AddressInfo;
  return {
    app,
    baseUrl: `http://127.0.0.1:${port}`,
    clock,
    http: () => request(server),
  };
}

export async function registerPlayer(
  testApp: TestApp,
  username: string,
): Promise<{ cookie: string; accountId: string }> {
  const response = await testApp
    .http()
    .post('/api/auth/register')
    .send({
      username,
      characterName: `Nhân vật ${username}`,
      password: 'correct horse battery staple',
    })
    .expect(201);
  return {
    cookie: sessionCookie(response.headers['set-cookie']),
    accountId: (response.body as { account: { id: string } }).account.id,
  };
}

export function sessionCookie(header: unknown): string {
  const cookies = Array.isArray(header) ? (header as string[]) : [];
  const session = cookies.find((value) => value.startsWith('island_session='));
  if (!session) throw new Error('Session cookie was not set.');
  return session.split(';')[0];
}
