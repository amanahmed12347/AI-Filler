import multer from 'multer';

export function uploadError(status, message) {
  return Object.assign(new Error(message), { profileStatus: status });
}

export function singleUpload(field, label, maxBytes) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes + 1, files: 1, fields: 0, headerPairs: 32 },
  }).single(field);

  return async (req, res) => {
    if (!req.is('multipart/form-data')) throw uploadError(415, 'Expected multipart/form-data.');
    await new Promise((resolve, reject) => upload(req, res, error => {
      if (!error) return resolve();
      const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      return reject(uploadError(status, status === 413 ? `${label} is too large.` : `Invalid multipart ${field} upload.`));
    }));
    const file = req.file;
    if (!file || !file.size) throw uploadError(400, `A nonempty ${field} is required.`);
    if (file.size > maxBytes) throw uploadError(413, `${label} is too large.`);
    return file;
  };
}
