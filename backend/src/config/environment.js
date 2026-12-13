import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backendDirectory = fileURLToPath(new URL('../../', import.meta.url));
export const loopback = '127.0.0.1';
export const defaultMongoUri = 'mongodb://127.0.0.1:27018/ai_filler_dev?replicaSet=aiFiller';

export function readConfig(env = process.env) {
  const host = env.HOST ?? loopback;
  const port = Number(env.PORT ?? 8082);
  const frontendOrigin = env.FRONTEND_ORIGIN ?? 'http://127.0.0.1:5173';
  const nodeEnv = env.NODE_ENV ?? 'development';
  const mongoUri = env.MONGODB_URI ?? defaultMongoUri;
  const storageDir = env.PRIVATE_STORAGE_DIR ?? '../.private';

  if (host !== loopback) throw new Error('HOST must be 127.0.0.1.');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid TCP port.');
  }
  if (!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(frontendOrigin) ||
      Number(frontendOrigin.split(':').at(-1)) > 65535) {
    throw new Error('FRONTEND_ORIGIN must be an HTTP loopback origin with a valid port.');
  }
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV must be development, test or production.');
  }
  const mongo = /^mongodb:\/\/127\.0\.0\.1:([1-9]\d{0,4})\/[\w-]+\?replicaSet=[\w-]+$/.exec(mongoUri);
  const localMongo = mongo && Number(mongo[1]) <= 65535;
  let atlasMongo = false;
  if (env.MONGODB_ALLOW_ATLAS === 'true' && nodeEnv !== 'test') {
    try {
      const url = new URL(mongoUri);
      atlasMongo = url.protocol === 'mongodb+srv:' && url.hostname.endsWith('.mongodb.net') &&
        Boolean(url.username && url.password) && !url.port && !url.hash && url.pathname === '/ai_filler' &&
        [...url.searchParams.keys()].every(key => ['retryWrites', 'w', 'appName'].includes(key));
    } catch {
      atlasMongo = false;
    }
  }
  if (!localMongo && !atlasMongo) {
    throw new Error('MONGODB_URI must specify a local replica set or an enabled dedicated Atlas database.');
  }
  if (!storageDir.trim() || storageDir.includes('\0')) {
    throw new Error('PRIVATE_STORAGE_DIR must be a valid path.');
  }
  return { host, port, frontendOrigin, nodeEnv, mongoUri, storageDir: path.resolve(backendDirectory, storageDir) };
}
