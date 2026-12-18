import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import {
  completeProfile,
  editProfile,
  getAvatarUploadUrl,
  getProfile,
  setAvatar,
} from './user.repo.ts';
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
const profileRow = {
  id: 'user-123',
  firstName: 'Sam',
  bio: null,
  avatarPath: null,
  birthdate: null,
  gender: null,
  genderSelfDescribed: null,
  energy: null,
  neighborhood: null,
  waitlistCity: null,
  profileCompletedAt: null,
};
const photoPath = 'user-123/avatar/0b6f8f3e-6d0a-4c62-9a57-2f1f4b8f2a10.jpg';

let db: ReturnType<typeof fakeDb>;
const useDb = (...results: unknown[][]) => {
  db = fakeDb(results);
  state.db = db.db;
};

const storage = (photo: boolean) => {
  const bucket = {
    exists: vi.fn(async (_path: string) => ({ data: photo, error: null })),
    remove: vi.fn(async (_paths: string[]) => ({ data: [], error: null })),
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
  it('returns the profile with a signed URL for the stored photo path', async () => {
    useDb([{ ...profileRow, avatarPath: photoPath, profileCompletedAt: new Date() }]);
    const bucket = storage(true);

    expect(await getProfile(auth)).toEqual({
      id: 'user-123',
      firstName: 'Sam',
      bio: null,
      avatar: { url: 'https://signed/avatar', cacheKey: photoPath },
      birthdate: null,
      gender: null,
      genderSelfDescribed: null,
      interests: [],
      energy: null,
      traits: [],
      location: null,
      onboardingStep: null,
      profileComplete: true,
    });
    expect(bucket.from).toHaveBeenCalledWith('amity-media');
    expect(bucket.createSignedUrl).toHaveBeenCalledWith(photoPath, 3600);
    expect(bucket.exists).not.toHaveBeenCalled();
  });

  it('returns picks and location, and the next onboarding step', async () => {
    useDb(
      [
        {
          ...profileRow,
          avatarPath: photoPath,
          birthdate: '1995-06-01',
          gender: 'nonbinary',
          genderSelfDescribed: 'genderfluid',
          energy: 'warm_up',
          neighborhood: 'ballard',
        },
      ],
      [{ slug: 'coffee' }, { slug: 'hiking' }, { slug: 'trivia' }],
      [{ slug: 'chill' }],
    );
    storage(true);

    expect(await getProfile(auth)).toMatchObject({
      birthdate: '1995-06-01',
      gender: 'nonbinary',
      genderSelfDescribed: 'genderfluid',
      interests: ['coffee', 'hiking', 'trivia'],
      energy: 'warm_up',
      traits: ['chill'],
      location: { kind: 'neighborhood', neighborhood: 'ballard' },
      onboardingStep: 'location',
      profileComplete: false,
    });
    expect(toSqlText(db.argsOf(1, 'where')?.[0])).toBe('"user_interests"."user_id" = $1');
    expect(toSqlText(db.argsOf(2, 'where')?.[0])).toBe('"user_traits"."user_id" = $1');
  });

  it('reports a waitlist city as the location', async () => {
    useDb([{ ...profileRow, waitlistCity: 'Portland' }]);
    storage(false);

    expect(await getProfile(auth)).toMatchObject({
      location: { kind: 'waitlist', city: 'Portland' },
      onboardingStep: 'photo',
    });
  });

  it('reports no photo without calling storage at all', async () => {
    useDb([profileRow]);
    const bucket = storage(false);

    expect(await getProfile(auth)).toMatchObject({ avatar: null, profileComplete: false });
    expect(bucket.from).not.toHaveBeenCalled();
  });

  it('fails instead of pretending there is no photo when storage errors', async () => {
    useDb([{ ...profileRow, avatarPath: photoPath }]);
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
  it('saves the profile and marks it complete in one conditional update', async () => {
    useDb(
      [{ id: 'user-123' }],
      [{ ...profileRow, avatarPath: photoPath, profileCompletedAt: new Date() }],
    );
    const bucket = storage(true);

    const result = await completeProfile(auth, { firstName: 'Sam', bio: '' });

    expect(db.queries[0]?.[0]?.method).toBe('update');
    const [values] = db.argsOf(0, 'set') as [Record<string, unknown>];
    expect(values).toEqual({ firstName: 'Sam', bio: null, profileCompletedAt: expect.any(Date) });
    const [where] = db.argsOf(0, 'where') as [unknown];
    expect(toSqlText(where)).toBe(
      '("users"."id" = $1 and "users"."profile_completed_at" is null and "users"."avatar_path" is not null)',
    );
    expect(bucket.exists).not.toHaveBeenCalled();
    expect(result.profileComplete).toBe(true);
  });

  it('refuses without a photo, with a code the app can act on', async () => {
    useDb([], [{ profileCompletedAt: null }]);

    await expect(completeProfile(auth, { firstName: 'Sam' })).rejects.toMatchObject({
      status: 400,
      message: 'Add a profile photo first.',
      code: 'avatar_required',
    });
  });

  it('answers 409 when the profile was already completed', async () => {
    useDb([], [{ profileCompletedAt: new Date() }]);

    await expect(completeProfile(auth, { firstName: 'Sam' })).rejects.toMatchObject({
      status: 409,
    });
  });

  it('answers 404 when the caller has no users row', async () => {
    useDb([], []);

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
  it('signs an upload to a new path in the caller’s own folder', async () => {
    const createSignedUploadUrl = vi.fn(async (_path: string) => ({
      data: { path: 'p', token: 't', signedUrl: 'u' },
      error: null,
    }));
    fakeStorage({ createSignedUploadUrl });

    expect(await getAvatarUploadUrl(auth)).toEqual({ path: 'p', token: 't', signedUrl: 'u' });
    const [first] = createSignedUploadUrl.mock.calls[0]!;
    expect(first).toMatch(/^user-123\/avatar\/[0-9a-f-]{36}\.jpg$/);

    await getAvatarUploadUrl(auth);
    expect(createSignedUploadUrl.mock.calls[1]![0]).not.toBe(first);
  });
});

describe('setAvatar', () => {
  it.each([
    ['another user’s folder', 'user-999/avatar/0b6f8f3e-6d0a-4c62-9a57-2f1f4b8f2a10.jpg'],
    ['a path outside avatar/', 'user-123/other/0b6f8f3e-6d0a-4c62-9a57-2f1f4b8f2a10.jpg'],
    ['a path that climbs out', 'user-123/avatar/../../user-999/avatar/x.jpg'],
    ['the legacy fixed path', 'user-123/avatar/current'],
  ])('rejects %s without touching storage or the database', async (_name, path) => {
    const bucket = storage(true);

    await expect(setAvatar(auth, { path })).rejects.toMatchObject({ status: 400 });
    expect(bucket.from).not.toHaveBeenCalled();
    expect(db.queries).toHaveLength(0);
  });

  it('refuses a path that was never uploaded', async () => {
    const bucket = storage(false);

    await expect(setAvatar(auth, { path: photoPath })).rejects.toMatchObject({ status: 400 });
    expect(bucket.exists).toHaveBeenCalledWith(photoPath);
    expect(db.queries).toHaveLength(0);
  });

  it('saves the new path on the caller’s row and deletes the photo it replaced', async () => {
    const oldPath = 'user-123/avatar/current';
    useDb([{ avatarPath: oldPath }], [], [{ ...profileRow, avatarPath: photoPath }]);
    const bucket = storage(true);

    const result = await setAvatar(auth, { path: photoPath });

    expect(db.argsOf(1, 'set')).toEqual([{ avatarPath: photoPath }]);
    expect(toSqlText(db.argsOf(1, 'where')?.[0])).toBe('"users"."id" = $1');
    expect(bucket.remove).toHaveBeenCalledWith([oldPath]);
    expect(result.avatar).toEqual({ url: 'https://signed/avatar', cacheKey: photoPath });
  });

  it('keeps the new photo when deleting the old one fails', async () => {
    useDb(
      [{ avatarPath: 'user-123/avatar/current' }],
      [],
      [{ ...profileRow, avatarPath: photoPath }],
    );
    const bucket = storage(true);
    bucket.remove.mockResolvedValue({ data: null, error: { message: 'denied' } } as never);

    await expect(setAvatar(auth, { path: photoPath })).resolves.toMatchObject({
      avatar: { cacheKey: photoPath },
    });
  });

  it('deletes nothing on the first photo', async () => {
    useDb([{ avatarPath: null }], [], [{ ...profileRow, avatarPath: photoPath }]);
    const bucket = storage(true);

    await setAvatar(auth, { path: photoPath });

    expect(bucket.remove).not.toHaveBeenCalled();
  });

  it('answers 404 when the caller has no users row', async () => {
    useDb([]);
    storage(true);

    await expect(setAvatar(auth, { path: photoPath })).rejects.toMatchObject({ status: 404 });
  });
});
