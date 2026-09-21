import { File, Paths } from 'expo-file-system';

export const PHOTO_UNAVAILABLE_MESSAGE =
  'Ảnh không còn trên máy (hệ thống đã dọn bộ nhớ tạm). Vui lòng chụp hoặc chọn lại ảnh.';

/** Thrown when a previously picked photo can no longer be read from disk. */
export class PhotoUnavailableError extends Error {
  constructor() {
    super(PHOTO_UNAVAILABLE_MESSAGE);
    this.name = 'PhotoUnavailableError';
  }
}

/**
 * expo-image-picker hands back a file inside the app's *cache* directory, which
 * Android may purge at any time (low storage). Copy the photo into the document
 * directory right after it is picked so it is still there when the driver
 * finally taps "hoàn tất". Falls back to the original uri if the copy fails,
 * so picking a photo never breaks because of this.
 */
export const persistPickedPhoto = async (uri: string): Promise<string> => {
  try {
    const extension = uri.split('?')[0].split('.').pop()?.toLowerCase() === 'png' ? 'png' : 'jpg';
    const target = new File(Paths.document, `picked_${Date.now()}.${extension}`);
    await new File(uri).copy(target, { overwrite: true });
    return target.uri;
  } catch (error) {
    console.warn('Could not persist the picked photo, using the original uri:', error);
    return uri;
  }
};

/** Throws PhotoUnavailableError when the file behind `uri` is gone. */
export const assertPhotoAvailable = (uri: string): void => {
  let exists = false;
  try {
    exists = new File(uri).exists;
  } catch {
    exists = false;
  }
  if (!exists) throw new PhotoUnavailableError();
};

/** Best-effort removal of a photo copied by persistPickedPhoto once it is uploaded. */
export const discardPickedPhoto = (uri: string | null | undefined): void => {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists && uri.startsWith(Paths.document.uri)) file.delete();
  } catch {
    // Nothing to clean up; the OS reclaims the document dir only on uninstall, so a leftover is harmless.
  }
};
