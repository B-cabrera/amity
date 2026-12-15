import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { AVATAR_JPEG_QUALITY, avatarResize } from './avatarImage';

/** Re-encodes any picked image (HEIC, PNG, huge camera shots) as a bounded JPEG. */
export async function prepareAvatar(source: { uri: string; width: number; height: number }) {
  const context = ImageManipulator.manipulate(source.uri);
  const resize = avatarResize(source);
  if (resize) context.resize(resize);

  const image = await context.renderAsync();
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: AVATAR_JPEG_QUALITY });

  context.release();
  image.release();
  return result;
}
