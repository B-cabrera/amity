import { describe, expect, it } from 'vitest';
import { AVATAR_MAX_DIMENSION, avatarResize } from './avatarImage';

describe('avatarResize', () => {
  it('keeps images that already fit', () => {
    expect(avatarResize({ width: 800, height: 800 })).toBeNull();
    expect(avatarResize({ width: AVATAR_MAX_DIMENSION, height: AVATAR_MAX_DIMENSION })).toBeNull();
  });

  it('scales the longer side down to the max, keeping the aspect ratio', () => {
    expect(avatarResize({ width: 3024, height: 3024 })).toEqual({ width: AVATAR_MAX_DIMENSION });
    expect(avatarResize({ width: 4032, height: 3024 })).toEqual({ width: AVATAR_MAX_DIMENSION });
    expect(avatarResize({ width: 3024, height: 4032 })).toEqual({ height: AVATAR_MAX_DIMENSION });
  });
});
