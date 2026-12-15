export const AVATAR_MAX_DIMENSION = 1080;
export const AVATAR_JPEG_QUALITY = 0.8;

type Size = { width: number; height: number };

/** Scales the longer side down to the max; never upscales. `null` means keep the size. */
export function avatarResize({ width, height }: Size): Partial<Size> | null {
  if (Math.max(width, height) <= AVATAR_MAX_DIMENSION) return null;
  return width >= height ? { width: AVATAR_MAX_DIMENSION } : { height: AVATAR_MAX_DIMENSION };
}
