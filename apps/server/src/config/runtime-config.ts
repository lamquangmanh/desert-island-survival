export interface RuntimeEnv {
  NODE_ENV?: string;
  DATABASE_URL?: string;
  TEST_DATABASE_URL?: string;
  PORT?: string;
  API_RATE_LIMIT_PER_MINUTE?: string;
}

export function validateRuntimeConfig(env: RuntimeEnv): void {
  if (env.NODE_ENV === 'test') return;
  if (!env.DATABASE_URL?.trim()) {
    throw new Error('DATABASE_URL must be configured outside test mode.');
  }
  try {
    const url = new URL(env.DATABASE_URL);
    if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:')
      throw new Error('invalid protocol');
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }
  if (
    env.PORT &&
    (!/^\d+$/.test(env.PORT) ||
      Number(env.PORT) < 1 ||
      Number(env.PORT) > 65535)
  )
    throw new Error('PORT must be an integer from 1 to 65535.');
  if (
    env.API_RATE_LIMIT_PER_MINUTE &&
    (!/^\d+$/.test(env.API_RATE_LIMIT_PER_MINUTE) ||
      Number(env.API_RATE_LIMIT_PER_MINUTE) < 1)
  )
    throw new Error('API_RATE_LIMIT_PER_MINUTE must be a positive integer.');
}
