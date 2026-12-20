import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import * as request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('/api/health (GET) reports API and database state separately', () => {
    return request(app.getHttpServer())
      .get('/api/health')
      .expect(200)
      .expect({
        service: 'island-survival-api',
        status: 'ok',
        database: { status: 'not_configured' },
      });
  });

  it('/api/ready (GET) is unavailable until PostgreSQL is configured', () => {
    return request(app.getHttpServer())
      .get('/api/ready')
      .expect(503)
      .expect({
        status: 'not_ready',
        database: { status: 'not_configured' },
      });
  });
});
