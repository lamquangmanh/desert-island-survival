import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(__dirname, '../../.env'), quiet: true });
process.env.NODE_ENV = 'test';
// The simulated journey sends hundreds of commands in a few real seconds.
process.env.API_RATE_LIMIT_PER_MINUTE = '5000';

const url = process.env.TEST_DATABASE_URL?.trim();
if (!url) {
  throw new Error(
    'TEST_DATABASE_URL must point to a dedicated *_test database for integration tests.',
  );
}
const databaseName = new URL(url).pathname.replace(/^\//, '');
if (!databaseName.endsWith('_test')) {
  throw new Error(
    `Refusing to run integration tests against "${databaseName}"; the name must end in _test.`,
  );
}
