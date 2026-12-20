import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { DatabaseHealthService } from './database-health.service';

describe('AppController', () => {
  let appController: AppController;
  const databaseHealth = {
    getStatus: jest.fn(),
  };

  beforeEach(async () => {
    databaseHealth.getStatus.mockReset().mockResolvedValue('not_configured');
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [{ provide: DatabaseHealthService, useValue: databaseHealth }],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  it('reports the API as alive when PostgreSQL is not configured', async () => {
    await expect(appController.getHealth()).resolves.toEqual({
      service: 'island-survival-api',
      status: 'ok',
      database: { status: 'not_configured' },
    });
  });

  it('reports liveness independently of database readiness', () => {
    expect(appController.getLiveness()).toEqual({ status: 'ok' });
  });
});
