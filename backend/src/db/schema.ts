import { eq } from 'drizzle-orm';
import { pgPolicy, pgTable, timestamp, uuid, varchar } from 'drizzle-orm/pg-core';
import { authenticatedRole, authUid, authUsers } from 'drizzle-orm/supabase';
import { BIO_MAX, FIRST_NAME_MAX } from '@amity/validation';

// Rows are created by the on_phone_confirmed trigger (supabase_setup migration).
export const users = pgTable(
  'users',
  {
    id: uuid()
      .primaryKey()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    phone: varchar({ length: 16 }).notNull().unique(),
    firstName: varchar({ length: FIRST_NAME_MAX }),
    bio: varchar({ length: BIO_MAX }),
    avatarPath: varchar({ length: 128 }),
    profileCompletedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    pgPolicy('users can read their own row', {
      to: authenticatedRole,
      for: 'select',
      using: eq(table.id, authUid),
    }),
  ],
);
