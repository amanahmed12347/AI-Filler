import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPrivateFiles } from './private-files.js';

const frontendPath = fileURLToPath(new URL('../../../frontend/', import.meta.url));

export async function initializeManagedFiles(config, kind, isReferenced, limit) {
  const relative = path.relative(frontendPath, config.storageDir);
  if (!relative || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))) {
    throw new Error('Private storage must be outside the frontend.');
  }
  const uri = new URL(config.mongoUri);
  const scope = createHash('sha256').update(uri.host + uri.pathname).digest('hex').slice(0, 24);
  const storage = await createPrivateFiles(path.join(config.storageDir, scope, kind));
  await storage.reconcile(isReferenced).catch(() => console.warn('Private file cleanup could not finish.'));
  return {
    store: bytes => storage.create(bytes),
    read: key => storage.read(key, limit),
    openRead: key => storage.openRead(key, limit),
    async cleanup(key) {
      if (!key) return true;
      try {
        if (!(await isReferenced(key))) await storage.remove(key);
        return true;
      } catch {
        console.warn('Private file cleanup deferred.');
        return false;
      }
    },
  };
}
