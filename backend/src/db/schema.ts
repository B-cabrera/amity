import { eq, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  index,
  jsonb,
  uniqueIndex,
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
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { authenticatedRole, authUid, authUsers } from 'drizzle-orm/supabase';
import {
  BIO_MAX,
  ENERGY_LEVELS,
  FIRST_NAME_MAX,
  GENDERS,
  MESSAGE_KINDS,
  MESSAGE_MAX,
  WAITLIST_CITY_MAX,
} from '@amity/validation';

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

// ---- Drops, pods and chat (M2) ----

export const dropEntryStatusEnum = pgEnum('drop_entry_status', ['matched', 'unmatched']);
/** M3 dissolves and closes pods; M2 only creates active ones. */
export const podStatusEnum = pgEnum('pod_status', ['active', 'dissolved', 'closed']);
export const conversationKindEnum = pgEnum('conversation_kind', ['pod', 'direct', 'group']);
export const messageKindEnum = pgEnum('message_kind', MESSAGE_KINDS);

/**
 * Security-definer checks (created in migration 0004) so policies on membership tables can look
 * at membership without their own policy recursing.
 */
const isPodMember = (podId: AnyPgColumn) => sql`private.is_pod_member(${podId})`;
const isConversationMember = (conversationId: AnyPgColumn) =>
  sql`private.is_conversation_member(${conversationId})`;

/** One batch run of the matcher. The job runner runs drops whose time has come and that aren't completed. */
export const drops = pgTable(
  'drops',
  {
    id: uuid().primaryKey().defaultRandom(),
    scheduledAt: timestamp({ withTimezone: true }).notNull().unique('drops_scheduled_at_unique'),
    /** When the pods this drop forms close: shortly before the next drop. */
    podsCloseAt: timestamp({ withTimezone: true }).notNull(),
    completedAt: timestamp({ withTimezone: true }),
    /** Matcher report: entrants, matched, pods per pass. */
    stats: jsonb(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  () => [readableByAnyUser()],
);

/** Everyone who was in a drop and whether it placed them. Written when the drop runs. */
export const dropEntries = pgTable(
  'drop_entries',
  {
    dropId: uuid()
      .notNull()
      .references(() => drops.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Copied from users at drop time. */
    openToGenders: genderEnum().array().notNull(),
    priority: smallint().notNull().default(0),
    status: dropEntryStatusEnum().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.dropId, table.userId] }),
    index('drop_entries_user_id_idx').on(table.userId),
    pgPolicy('users can read their own drop entries', {
      to: authenticatedRole,
      for: 'select',
      using: eq(table.userId, authUid),
    }),
  ],
);

/** pod, direct (1-on-1) and group chats share one model. */
export const conversations = pgTable(
  'conversations',
  {
    id: uuid().primaryKey().defaultRandom(),
    kind: conversationKindEnum().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    pgPolicy('members can read their conversations', {
      to: authenticatedRole,
      for: 'select',
      using: isConversationMember(table.id),
    }),
  ],
);

export const conversationMembers = pgTable(
  'conversation_members',
  {
    conversationId: uuid()
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    joinedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.conversationId, table.userId] }),
    index('conversation_members_user_id_idx').on(table.userId),
    pgPolicy('members can see who is in their conversations', {
      to: authenticatedRole,
      for: 'select',
      using: isConversationMember(table.conversationId),
    }),
  ],
);

export const messages = pgTable(
  'messages',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    conversationId: uuid()
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    /** null for system messages. */
    userId: uuid().references(() => users.id, { onDelete: 'set null' }),
    kind: messageKindEnum().notNull().default('user'),
    body: varchar({ length: MESSAGE_MAX }).notNull(),
    /** Set by the sender's app; makes sends idempotent and matches live copies to optimistic ones. */
    clientId: uuid(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // newest-first pages per conversation
    index('messages_conversation_id_id_idx').on(table.conversationId, table.id),
    uniqueIndex('messages_user_id_client_id_idx').on(table.userId, table.clientId),
    pgPolicy('members can read messages in their conversations', {
      to: authenticatedRole,
      for: 'select',
      using: isConversationMember(table.conversationId),
    }),
  ],
);

export const pods = pgTable(
  'pods',
  {
    id: uuid().primaryKey().defaultRandom(),
    dropId: uuid()
      .notNull()
      .references(() => drops.id),
    conversationId: uuid()
      .notNull()
      .unique('pods_conversation_id_unique')
      .references(() => conversations.id),
    /** Shown in headlines. Members' neighborhoods are never stored on the pod. */
    city: varchar({ length: WAITLIST_CITY_MAX }).notNull(),
    /** 1-based matcher pass that formed the pod; fill joins keep the pod's pass. */
    pass: smallint().notNull(),
    headline: varchar({ length: 200 }).notNull(),
    status: podStatusEnum().notNull().default('active'),
    closesAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('pods_drop_id_idx').on(table.dropId),
    pgPolicy('members can read their pods', {
      to: authenticatedRole,
      for: 'select',
      using: isPodMember(table.id),
    }),
  ],
);

export const podMembers = pgTable(
  'pod_members',
  {
    podId: uuid()
      .notNull()
      .references(() => pods.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    joinedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.podId, table.userId] }),
    index('pod_members_user_id_idx').on(table.userId),
    pgPolicy('members can see who is in their pods', {
      to: authenticatedRole,
      for: 'select',
      using: isPodMember(table.podId),
    }),
  ],
);

/** Interests every member picked when the pod formed. */
export const podInterests = pgTable(
  'pod_interests',
  {
    podId: uuid()
      .notNull()
      .references(() => pods.id, { onDelete: 'cascade' }),
    interestId: integer()
      .notNull()
      .references(() => interests.id),
  },
  (table) => [
    primaryKey({ columns: [table.podId, table.interestId] }),
    pgPolicy('members can read their pods interests', {
      to: authenticatedRole,
      for: 'select',
      using: isPodMember(table.podId),
    }),
  ],
);
