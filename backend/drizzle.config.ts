import { config } from 'dotenv';
import { defineConfig } from 'drizzle-kit';

config({ path: new URL('.env', import.meta.url), quiet: true });

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dialect: 'postgresql',
  casing: 'snake_case',
  schemaFilter: ['public'],
  entities: { roles: { provider: 'supabase' } },
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
