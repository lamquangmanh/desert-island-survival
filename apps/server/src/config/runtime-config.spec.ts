import { describe, expect, it } from '@jest/globals';
import { validateRuntimeConfig } from './runtime-config';

describe('runtime config', () => {
  it('allows test mode with isolated database config', () => {
    expect(() => validateRuntimeConfig({ NODE_ENV: 'test' })).not.toThrow();
  });

  it('requires a PostgreSQL URL outside test mode', () => {
    expect(() => validateRuntimeConfig({ NODE_ENV: 'production' })).toThrow(
      /DATABASE_URL/,
    );
    expect(() =>
      validateRuntimeConfig({
        NODE_ENV: 'production',
        DATABASE_URL: 'http://db',
      }),
    ).toThrow(/PostgreSQL/);
  });

  it('validates port and rate limit', () => {
    expect(() =>
      validateRuntimeConfig({
        DATABASE_URL: 'postgresql://game:secret@localhost:5432/island',
        PORT: '70000',
      }),
    ).toThrow(/PORT/);
    expect(() =>
      validateRuntimeConfig({
        DATABASE_URL: 'postgresql://game:secret@localhost:5432/island',
        API_RATE_LIMIT_PER_MINUTE: '0',
      }),
    ).toThrow(/API_RATE_LIMIT_PER_MINUTE/);
  });
});
