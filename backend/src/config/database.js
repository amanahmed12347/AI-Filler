import mongoose from 'mongoose';

export async function connectDatabase(uri, { timeout = 4000 } = {}) {
  const atlas = uri.startsWith('mongodb+srv:');
  if (atlas) {
    let name;
    try { name = new URL(uri).pathname; } catch {}
    if (name !== '/ai_filler') throw new Error('Atlas requires the dedicated ai_filler database.');
  }
  const connection = mongoose.createConnection(uri, {
    serverSelectionTimeoutMS: timeout,
    autoIndex: false,
    autoCreate: false,
    ...(atlas ? { tls: true } : {}),
  });
  try {
    const connected = await connection.asPromise();
    if (atlas && connected.name !== 'ai_filler') throw new Error('Unexpected Atlas database.');
    return connected;
  } catch {
    await connection.close().catch(() => {});
    throw new Error(atlas ? 'Unable to connect to the dedicated Atlas database.' :
      'Unable to connect to the local MongoDB replica set.');
  }
}

export async function databaseReady(connection) {
  if (connection.readyState !== 1) return false;
  try {
    const result = await connection.db.admin().command({ hello: 1 }, { timeoutMS: 1000 });
    return Boolean(result.isWritablePrimary && result.setName);
  } catch {
    return false;
  }
}
