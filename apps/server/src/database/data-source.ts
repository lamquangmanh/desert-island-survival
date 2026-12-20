import 'dotenv/config';
import { DataSource } from 'typeorm';
import { DATABASE_ENTITIES } from './entities';

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  throw new Error(
    'DATABASE_URL must be configured before running database migrations.',
  );
}

export default new DataSource({
  type: 'postgres',
  url: databaseUrl,
  entities: DATABASE_ENTITIES,
  migrations: [__dirname + '/migrations/*{.ts,.js}'],
  synchronize: false,
});
