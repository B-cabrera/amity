import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { completeProfile, editProfile, getAvatarUploadUrl, getProfile } from './user.repo.ts';
import { fakeStorage } from '../../test/fakes.ts';
import { fakeDb, toSqlText } from '../../test/fakeDb.ts';

const state = vi.hoisted(() => ({ db: {} as object }));

vi.mock('../db/index.ts', () => ({
  get admin() {
    return state.db;
  },
  dbAs: () => ({ rls: (work: (tx: object) => unknown) => work(state.db) }),
}));
vi.mock('../db/supabase.ts');

const auth = { user: { id: 'user-123' } as User, accessToken: 'token' };
const profileRow = { id: 'user-123', firstName: 'Sam', bio: null, profileCompletedAt: null };

let db: ReturnType<typeof fakeDb>;
const useDb = (...results: unknown[][]) => {
  db = fakeDb(results);
  state.db = db.db;
};

const storage = (photo: boolean) => {
  const bucket = {
    exists: vi.fn(async (_path: string) => ({ data: photo, error: null })),
    createSignedUrl: vi.fn(async (_path: string, _ttl: number) => ({
      data: { signedUrl: 'https://signed/avatar' },
      error: null,
    })),
  };
  const from = fakeStorage(bucket);
  return { ...bucket, from };
};

beforeEach(() => useDb());

describe('getProfile', () => {
  it('returns the profile with a signed photo URL for the caller’s own path', async () => {
    useDb([{ ...profileRow, profileCompletedAt: new Date() }]);
    const bucket = storage(true);

    expect(await getProfile(auth)).toEqual({
      id: 'user-123',
      firstName: 'Sam',
      bio: null,
      avatarUrl: 'https://signed/avatar',
      profileComplete: true,
    });
    expect(bucket.from).toHaveBeenCalledWith('amity-media');
    expect(bucket.createSignedUrl).toHaveBeenCalledWith('user-123/avatar/current', 3600);
  });

  it('reports an incomplete profile and no photo without signing anything', async () => {
    useDb([profileRow]);
    const bucket = storage(false);

    expect(await getProfile(auth)).toMatchObject({ avatarUrl: null, profileComplete: false });
    expect(bucket.createSignedUrl).not.toHaveBeenCalled();
  });

  it('fails instead of pretending there is no photo when storage errors', async () => {
    useDb([profileRow]);
    const bucket = storage(true);
    bucket.createSignedUrl.mockResolvedValue({ data: null, error: { message: 'denied' } } as never);

    await expect(getProfile(auth)).rejects.toThrow('denied');
  });

  it('answers 404 when the caller has no users row', async () => {
    useDb([]);
    storage(false);

    await expect(getProfile(auth)).rejects.toMatchObject({ status: 404 });
  });
});

describe('completeProfile', () => {
  it('refuses without a photo and never touches the database', async () => {
    storage(false);

    await expect(completeProfile(auth, { firstName: 'Sam' })).rejects.toMatchObject({
      status: 400,
      message: 'Add a profile photo first.',
    });
    expect(db.queries).toHaveLength(0);
  });

  it('saves the profile and marks it complete in one conditional update', async () => {
    useDb([{ id: 'user-123' }], [{ ...profileRow, profileCompletedAt: new Date() }]);
    storage(true);

    const result = await completeProfile(auth, { firstName: 'Sam', bio: '' });

    expect(db.queries[0]?.[0]?.method).toBe('update');
    const [values] = db.argsOf(0, 'set') as [Record<string, unknown>];
    expect(values).toEqual({ firstName: 'Sam', bio: null, profileCompletedAt: expect.any(Date) });
    const [where] = db.argsOf(0, 'where') as [unknown];
    expect(toSqlText(where)).toBe('("users"."id" = $1 and "users"."profile_completed_at" is null)');
    expect(result.profileComplete).toBe(true);
  });

  it('answers 409 when the profile was already completed', async () => {
    useDb([], [{ id: 'user-123' }]);
    storage(true);

    await expect(completeProfile(auth, { firstName: 'Sam' })).rejects.toMatchObject({
      status: 409,
    });
  });

  it('answers 404 when the caller has no users row', async () => {
    useDb([], []);
    storage(true);

    await expect(completeProfile(auth, { firstName: 'Sam' })).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe('editProfile', () => {
  it('only updates the caller’s row, and an empty bio clears it', async () => {
    useDb([{ id: 'user-123' }], [profileRow]);
    storage(false);

    await editProfile(auth, { bio: '' });

    expect(db.argsOf(0, 'set')).toEqual([{ firstName: undefined, bio: null }]);
    expect(toSqlText(db.argsOf(0, 'where')?.[0])).toBe('"users"."id" = $1');
  });

  it('leaves the bio alone when only the name changes', async () => {
    useDb([{ id: 'user-123' }], [profileRow]);
    storage(false);

    await editProfile(auth, { firstName: 'Samira' });

    expect(db.argsOf(0, 'set')).toEqual([{ firstName: 'Samira', bio: undefined }]);
  });

  it('answers 404 when the caller has no users row', async () => {
    useDb([]);

    await expect(editProfile(auth, { bio: 'hi' })).rejects.toMatchObject({ status: 404 });
  });
});

describe('getAvatarUploadUrl', () => {
  it('signs an upload to the caller’s own photo path', async () => {
    const createSignedUploadUrl = vi.fn(async (_path: string, _opts: object) => ({
      data: { path: 'p', token: 't', signedUrl: 'u' },
      error: null,
    }));
    fakeStorage({ createSignedUploadUrl });

    expect(await getAvatarUploadUrl(auth)).toEqual({ path: 'p', token: 't', signedUrl: 'u' });
    expect(createSignedUploadUrl).toHaveBeenCalledWith('user-123/avatar/current', { upsert: true });
  });
});
