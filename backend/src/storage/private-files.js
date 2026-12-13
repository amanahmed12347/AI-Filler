import { constants } from 'node:fs';
import { lstat, mkdir, open, readdir, realpath, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const keyPattern = /^[a-f0-9]{32}$/;
const stagePattern = /^[a-f0-9]{32}\.tmp$/;
const oneHour = 60 * 60 * 1000;

async function ensureDirectory(directory) {
  const parent = path.dirname(directory);
  if (parent !== directory) {
    await ensureDirectory(parent);
    await mkdir(directory, { mode: 0o700 }).catch(error => {
      if (error.code !== 'EEXIST') throw error;
    });
  }
  const info = await lstat(directory);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Unsafe storage directory.');
}

export async function createPrivateFiles(directory) {
  const root = path.resolve(directory);
  await ensureDirectory(root);
  const canonical = await realpath(root);
  if (path.relative(root, canonical)) throw new Error('Unsafe storage directory.');

  async function locate(name) {
    if (!keyPattern.test(name) && !stagePattern.test(name)) throw new Error('Invalid storage identifier.');
    if (path.relative(canonical, await realpath(root))) throw new Error('Storage directory changed.');
    return path.join(canonical, name);
  }

  async function statFile(file) {
    const stat = await lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) throw new Error('Unsafe stored file.');
    return stat;
  }

  async function remove(key) {
    const file = await locate(key);
    try {
      await statFile(file);
      await unlink(file);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }

  async function openRead(key, maxBytes) {
    if (!keyPattern.test(key)) throw new Error('Invalid storage identifier.');
    const file = await locate(key);
    const before = await statFile(file);
    const handle = await open(file, constants.O_RDONLY | (process.platform === 'win32' ? 0 : constants.O_NOFOLLOW));
    try {
      const opened = await handle.stat();
      if (opened.ino !== before.ino || opened.dev !== before.dev || !opened.isFile() || opened.size > maxBytes) {
        throw new Error('Unsafe stored file.');
      }
      return { handle, size: opened.size };
    } catch (error) {
      await handle.close();
      throw error;
    }
  }

  return {
    async create(bytes) {
      const key = randomUUID().replaceAll('-', '');
      const temporary = await locate(key + '.tmp');
      const destination = await locate(key);
      const handle = await open(temporary, 'wx', 0o600);
      let promoted = false;
      try {
        try {
          await handle.writeFile(bytes);
          await handle.sync();
        } finally {
          await handle.close();
        }
        await rename(temporary, destination);
        promoted = true;
        return key;
      } finally {
        if (!promoted) await remove(key + '.tmp').catch(() => {});
      }
    },
    openRead,
    async read(key, maxBytes) {
      const { handle, size } = await openRead(key, maxBytes);
      try {
        const bytes = Buffer.alloc(size);
        let offset = 0;
        while (offset < bytes.length) {
          const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, offset);
          if (bytesRead === 0) throw new Error('Stored file is incomplete.');
          offset += bytesRead;
        }
        return bytes;
      } finally {
        await handle.close();
      }
    },
    async exists(key) {
      if (!keyPattern.test(key)) throw new Error('Invalid storage identifier.');
      const file = await locate(key);
      try {
        await statFile(file);
        return true;
      } catch (error) {
        if (error.code === 'ENOENT') return false;
        throw error;
      }
    },
    async remove(key) {
      if (!keyPattern.test(key)) throw new Error('Invalid storage identifier.');
      await remove(key);
    },
    async reconcile(isReferenced, now = Date.now()) {
      for (const name of await readdir(root)) {
        if (!keyPattern.test(name) && !stagePattern.test(name)) continue;
        const file = await locate(name);
        const info = await statFile(file).catch(error => {
          if (error.code !== 'ENOENT') throw error;
        });
        if (!info || now - info.mtimeMs < oneHour) continue;
        if (stagePattern.test(name) || !(await isReferenced(name))) await remove(name);
      }
    },
  };
}
