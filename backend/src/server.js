import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { createApp } from './app.js';
import { connectDatabase, databaseReady } from './config/database.js';
import { readConfig } from './config/environment.js';
import { initializeResumes } from './modules/resumes/routes.js';
import { initializePhotos } from './modules/profile/photos.js';
import { createPersistence } from './db/persistence.js';

export async function startServer(config, { connect = connectDatabase, initialize = createPersistence, initializeStorage = initializePhotos, initializeResumeStorage = initializeResumes, ai } = {}) {
  const connection = await connect(config.mongoUri);
  let persistence;
  let photos;
  let resumes;
  try {
    persistence = await initialize(connection);
    if (persistence) {
      photos = await initializeStorage(config, persistence);
      resumes = await initializeResumeStorage(config, persistence);
    }
  } catch {
    await connection.close().catch(() => {});
    throw new Error('Unable to initialize database persistence.');
  }
  const app = createApp({ config, persistence, photos, resumes, ai, isDatabaseReady: () => databaseReady(connection) });
  const server = createServer({ requestTimeout: 10000, headersTimeout: 5000 }, app);
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(config.port, config.host, resolve);
    });
  } catch {
    await connection.close();
    throw new Error('Unable to listen on the configured loopback port.');
  }

  let closing;
  function shutdown() {
    closing ??= (async () => {
      const timer = setTimeout(() => server.closeAllConnections(), 5000);
      timer.unref();
      try {
        await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
      } finally {
        clearTimeout(timer);
        await connection.close();
      }
    })();
    return closing;
  }
  return { server, shutdown };
}

async function main() {
  const config = readConfig();
  const { shutdown } = await startServer(config);
  const stop = async () => {
    try {
      await shutdown();
      console.info('Backend and MongoDB connection closed.');
    } catch {
      console.error('Backend shutdown failed.');
      process.exitCode = 1;
    }
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  console.info(`Backend listening at http://${config.host}:${config.port}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
