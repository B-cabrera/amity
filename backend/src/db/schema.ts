import { eq, sql } from 'drizzle-orm';
import {
  boolean,
  index,
  check,
  date,
  integer,
  pgEnum,
  pgPolicy,
  pgTable,
  primaryKey,
  smallint,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { authenticatedRole, authUid, authUsers } from 'drizzle-orm/supabase';
import { BIO_MAX, ENERGY_LEVELS, FIRST_NAME_MAX, GENDERS } from '@amity/validation';

export const genderEnum = pgEnum('gender', GENDERS);
export const energyEnum = pgEnum('energy', ENERGY_LEVELS);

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
    birthdate: date({ mode: 'string' }),
    gender: genderEnum(),
    genderSelfDescribed: varchar({ length: 40 }),
    openToGenders: genderEnum()
      .array()
      .notNull()
      .default(sql`'{woman,man,nonbinary}'::gender[]`),
    energy: energyEnum(),
    /** A neighborhood slug from @amity/validation. Never shown to other users. */
    neighborhood: varchar({ length: 40 }),
    /** Set instead of a neighborhood when the user lives outside the covered area. */
    waitlistCity: varchar({ length: 60 }),
    profileCompletedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    pgPolicy('users can read their own row', {
      to: authenticatedRole,
      for: 'select',
      using: eq(table.id, authUid),
    }),
    check(
      'users_open_to_own_gender',
      sql`${table.gender} is null or ${table.gender} = any(${table.openToGenders})`,
    ),
    check(
      'users_neighborhood_or_waitlist',
      sql`${table.neighborhood} is null or ${table.waitlistCity} is null`,
    ),
  ],
);

const readableByAnyUser = () =>
  pgPolicy('signed-in users can read', {
    to: authenticatedRole,
    for: 'select',
    using: sql`true`,
  });

export const interestCategories = pgTable(
  'interest_categories',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    slug: varchar({ length: 40 }).notNull().unique(),
    name: varchar({ length: 40 }).notNull(),
    emoji: varchar({ length: 8 }).notNull(),
    sortOrder: smallint().notNull(),
  },
  () => [readableByAnyUser()],
);

export const interests = pgTable(
  'interests',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    slug: varchar({ length: 40 }).notNull().unique(),
    name: varchar({ length: 40 }).notNull(),
    categoryId: integer()
      .notNull()
      .references(() => interestCategories.id),
    /** Retired interests stay for existing picks and history but can't be picked. */
    active: boolean().notNull().default(true),
    sortOrder: smallint().notNull(),
  },
  () => [readableByAnyUser()],
);

export const userInterests = pgTable(
  'user_interests',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    interestId: integer()
      .notNull()
      .references(() => interests.id),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.interestId] }),
    // popularity counts group by interest
    index('user_interests_interest_id_idx').on(table.interestId),
    pgPolicy('users can read their own interests', {
      to: authenticatedRole,
      for: 'select',
      using: eq(table.userId, authUid),
    }),
  ],
);

/** Style traits only; energy is a single enum value on users. */
export const traits = pgTable(
  'traits',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    slug: varchar({ length: 40 }).notNull().unique(),
    name: varchar({ length: 40 }).notNull(),
    sortOrder: smallint().notNull(),
  },
  () => [readableByAnyUser()],
);

export const userTraits = pgTable(
  'user_traits',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    traitId: integer()
      .notNull()
      .references(() => traits.id),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.traitId] }),
    pgPolicy('users can read their own traits', {
      to: authenticatedRole,
      for: 'select',
      using: eq(table.userId, authUid),
    }),
  ],
);
