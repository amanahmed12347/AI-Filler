import mongoose from 'mongoose';
import { defaultMongoUri } from '../src/config/environment.js';

const operation = process.argv[2];
if (!['init', 'stop'].includes(operation)) {
  console.error('Usage: npm run mongo -- init|stop');
  process.exitCode = 1;
} else {
  const url = new URL(defaultMongoUri);
  if (process.env.MONGODB_LOCAL_PORT) url.port = process.env.MONGODB_LOCAL_PORT;
  const setName = url.searchParams.get('replicaSet');
  const connection = mongoose.createConnection(`mongodb://${url.host}/admin?directConnection=true`, {
    serverSelectionTimeoutMS: 3000,
  });
  try {
    await connection.asPromise();
    const admin = connection.db.admin();
    if (operation === 'init') {
      try {
        await admin.command({
          replSetInitiate: { _id: setName, members: [{ _id: 0, host: url.host }] },
        });
      } catch (error) {
        if (error.codeName !== 'AlreadyInitialized') throw error;
      }
      for (let attempt = 0; attempt < 40; attempt++) {
        const hello = await admin.command({ hello: 1 });
        if (hello.setName && hello.setName !== setName) throw new Error('Unexpected replica set.');
        if (hello.isWritablePrimary && hello.setName === setName) {
          console.log('Local replica set is ready.');
          break;
        }
        if (attempt === 39) throw new Error('Primary election timed out.');
        await new Promise(resolve => setTimeout(resolve, 250));
      }
    } else {
      const hello = await admin.command({ hello: 1 });
      if (hello.setName !== setName) throw new Error('Unexpected replica set.');
      try {
        await admin.command({ shutdown: 1, force: true, timeoutSecs: 1 });
      } catch (error) {
        if (error.name !== 'MongoNetworkError') throw error;
      }
      console.log('Local MongoDB shutdown requested.');
    }
  } catch {
    console.error('Local replica-set operation failed. Check its process and port.');
    process.exitCode = 1;
  } finally {
    await connection.close();
  }
}
