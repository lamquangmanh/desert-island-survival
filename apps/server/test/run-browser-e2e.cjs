const { randomBytes } = require('node:crypto');
const { spawn } = require('node:child_process');
const { resolve } = require('node:path');
const root = resolve(__dirname, '..');
const clientRoot = resolve(root, '../client');
require('dotenv').config({ path: resolve(root, '.env'), quiet: true });
const { Client } = require('pg');
const name = `copilot_${randomBytes(12).toString('hex')}_test`;

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not configured');
  const admin = new Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  let created = false;
  let app;
  try {
    await admin.query(`CREATE DATABASE "${name}"`);
    created = true;
    const url = new URL(process.env.DATABASE_URL);
    url.pathname = `/${name}`;
    process.env.DATABASE_URL = url.toString();
    process.env.TEST_DATABASE_URL = url.toString();
    process.env.NODE_ENV = 'test';
    process.env.TS_NODE_PROJECT = resolve(root, 'tsconfig.json');
    process.env.TS_NODE_COMPILER_OPTIONS = JSON.stringify({ module: 'commonjs', moduleResolution: 'node' });
    require('ts-node/register/transpile-only');
    const dataSource = require('../src/database/data-source.ts').default;
    await dataSource.initialize();
    try {
      await dataSource.runMigrations();
    } finally {
      await dataSource.destroy();
    }
    const { NestFactory } = require('@nestjs/core');
    const { AppModule } = require('../src/app.module.ts');
    const { configureApp } = require('../src/app.setup.ts');
    app = await NestFactory.create(AppModule, { logger: ['error', 'warn'] });
    configureApp(app);
    await app.listen(0, '127.0.0.1');
    const port = app.getHttpServer().address().port;
    const playwright = require.resolve('@playwright/test/cli', { paths: [clientRoot] });
    const child = spawn(process.execPath, [playwright, 'test', process.env.ISLAND_BROWSER_SPEC || 'quest-live'], {
      cwd: clientRoot,
      stdio: 'inherit',
      env: {
        ...process.env,
        ISLAND_LIVE_E2E: '1',
        ISLAND_API_PROXY_TARGET: `http://127.0.0.1:${port}`,
      },
    });
    const onInterrupt = () => child.kill('SIGINT');
    const onTerminate = () => child.kill('SIGINT');
    process.once('SIGINT', onInterrupt);
    process.once('SIGTERM', onTerminate);
    try {
      const code = await new Promise((resolveExit, reject) => {
        child.once('error', reject);
        child.once('exit', (status) => resolveExit(status ?? 1));
      });
      process.exitCode = code;
    } finally {
      process.removeListener('SIGINT', onInterrupt);
      process.removeListener('SIGTERM', onTerminate);
    }
  } finally {
    try {
      if (app) await app.close();
      if (created) {
        await admin.query(`DROP DATABASE "${name}"`);
        console.log('Isolated test database removed.');
      }
    } finally {
      await admin.end();
    }
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
