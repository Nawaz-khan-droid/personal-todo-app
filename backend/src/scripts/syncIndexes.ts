import { dbConnect, dbDisconnect } from '../config/db.ts';
import { LoginAttempt } from '../models/LoginAttempt.ts';
import { Session } from '../models/Session.ts';
import { Task } from '../models/Task.ts';
import { User } from '../models/User.ts';

/**
 * Synchronizes Mongoose schema indexes directly to MongoDB Atlas Cluster0.
 */
async function syncAllIndexes(): Promise<void> {
  await dbConnect();

  const models = [
    { name: 'users', collection: User },
    { name: 'sessions', collection: Session },
    { name: 'loginattempts', collection: LoginAttempt },
    { name: 'tasks', collection: Task },
  ] as const;

  for (const { name, collection } of models) {
    await collection.createCollection().catch(() => {});
    await collection.syncIndexes();
    const indexes = await collection.collection.indexes();
    console.log(
      `[db:sync-indexes] ${name}: ${indexes.map((idx) => idx.name).join(', ')}`
    );
  }
}

syncAllIndexes()
  .then(async () => {
    await dbDisconnect();
    process.exit(0);
  })
  .catch(async (err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[db:sync-indexes] Failed:', message);
    await dbDisconnect();
    process.exit(1);
  });
