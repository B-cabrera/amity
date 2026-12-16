import { describe, expect, it } from 'vitest';
import { buildAvatarUploadRequest, uploadErrorMessage } from './avatarUploadRequest';

const SIGNED_URL =
  'https://project.supabase.co/storage/v1/object/upload/sign/amity-media/user-1/avatar/0b6f8f3e-6d0a-4c62-9a57-2f1f4b8f2a10.jpg?token=abc';

describe('buildAvatarUploadRequest', () => {
  it('PUTs raw JPEG bytes to the signed URL without overwriting, like supabase-js uploadToSignedUrl', () => {
    expect(buildAvatarUploadRequest(SIGNED_URL)).toEqual({
      url: SIGNED_URL,
      method: 'PUT',
      headers: {
        'content-type': 'image/jpeg',
        'cache-control': 'max-age=3600',
      },
    });
  });

  it('sends no credentials besides the token in the URL', () => {
    const { headers } = buildAvatarUploadRequest(SIGNED_URL);
    expect(Object.keys(headers).map((h) => h.toLowerCase())).not.toContain('authorization');
    expect(Object.keys(headers).map((h) => h.toLowerCase())).not.toContain('apikey');
  });
});

describe('uploadErrorMessage', () => {
  const storageError = (message: string, statusCode = '400') =>
    JSON.stringify({ statusCode, error: 'Error', message });

  it('explains a photo over the size limit', () => {
    expect(uploadErrorMessage(413, '')).toMatch(/too large/);
    expect(
      uploadErrorMessage(400, storageError('The object exceeded the maximum allowed size', '413')),
    ).toMatch(/too large/);
  });

  it('explains a rejected file type', () => {
    expect(uploadErrorMessage(400, storageError('mime type image/gif is not supported'))).toMatch(
      /isn't supported/,
    );
  });

  it('explains an expired upload link', () => {
    expect(uploadErrorMessage(400, storageError('"exp" claim timestamp check failed jwt'))).toMatch(
      /expired/,
    );
  });

  it('falls back to a generic message for anything else, including non-JSON bodies', () => {
    expect(uploadErrorMessage(500, '<html>Bad gateway</html>')).toBe(
      "Couldn't upload your photo. Please try again.",
    );
  });
});
