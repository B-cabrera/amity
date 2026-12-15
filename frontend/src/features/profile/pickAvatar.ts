import * as ImagePicker from 'expo-image-picker';

export type AvatarSource = 'library' | 'camera';

export type PickResult =
  | { status: 'picked'; asset: ImagePicker.ImagePickerAsset }
  | { status: 'cancelled' }
  | { status: 'cameraDenied'; canAskAgain: boolean };

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  allowsEditing: true,
  aspect: [1, 1],
  quality: 1,
};

/** The system photo picker needs no permission; only the camera does. */
export async function pickAvatar(source: AvatarSource): Promise<PickResult> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      return { status: 'cameraDenied', canAskAgain: permission.canAskAgain };
    }
  }

  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync({
          ...PICKER_OPTIONS,
          cameraType: ImagePicker.CameraType.front,
        })
      : await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS);

  if (result.canceled) return { status: 'cancelled' };
  return { status: 'picked', asset: result.assets[0] };
}
