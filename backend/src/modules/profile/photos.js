import sharp from 'sharp';
import { initializeManagedFiles } from '../../storage/managed-files.js';
import { singleUpload, uploadError } from '../../storage/upload.js';

export const maxPhotoBytes = 5 * 1024 * 1024;
const maxPhotoPixels = 16_000_000;
const mimeByFormat = { jpeg: 'image/jpeg', png: 'image/png' };
const upload = singleUpload('photo', 'Photo', maxPhotoBytes);

export async function initializePhotos(config, store) {
  const isReferenced = async key => Boolean(await store.models.UserProfile.exists({ 'photo.storageKey': key }));
  return initializeManagedFiles(config, 'photos', isReferenced, maxPhotoBytes);
}

export async function parsePhoto(req, res) {
  const file = await upload(req, res);
  if (!Object.values(mimeByFormat).includes(file.mimetype)) throw uploadError(415, 'Unsupported photo type.');
  const decoder = sharp(file.buffer, { failOn: 'warning', limitInputPixels: maxPhotoPixels });
  try {
    const metadata = await decoder.metadata();
    if (mimeByFormat[metadata.format] !== file.mimetype || metadata.width > 8192 || metadata.height > 8192) {
      throw new Error('Unsupported image data.');
    }
    await decoder.raw().toBuffer();
  } catch {
    throw uploadError(422, 'Photo content is invalid or does not match its declared type.');
  }
  return { bytes: file.buffer, contentType: file.mimetype, size: file.size };
}
