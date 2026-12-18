import dns from 'dns';
import mongoose, { type ConnectOptions, type Mongoose } from 'mongoose';
import { attachDatabasePool } from '@vercel/functions';
import { env } from './env.ts';

interface MongooseConnectionCache {
  conn: Mongoose | null;
  promise: Promise<Mongoose> | null;
  poolAttached: boolean;
}

type GlobalWithMongooseCache = typeof globalThis & {
  __mongooseConnectionCache?: MongooseConnectionCache;
};

const globalWithCache = globalThis as GlobalWithMongooseCache;
const cache: MongooseConnectionCache =
  globalWithCache.__mongooseConnectionCache ||
  (globalWithCache.__mongooseConnectionCache = {
    conn: null,
    promise: null,
    poolAttached: false,
  });

/**
 * Establishes or reuses a MongoDB Atlas M0-tuned Mongoose connection.
 * Safe under concurrent serverless cold starts: shares a single in-flight promise
 * and clears failed promises so subsequent requests can recover.
 */
export async function dbConnect(): Promise<Mongoose> {
  if (cache.conn && mongoose.connection.readyState === 1) {
    return cache.conn;
  }

  if (!cache.promise) {
    // On local Windows setups Node c-ares may default to loopback 127.0.0.1 and refuse SRV lookups.
    if (!env.isVercel && env.mongodbUrl.startsWith('mongodb+srv://')) {
      const servers = dns.getServers();
      if (servers.length === 0 || servers.every((ip) => ip === '127.0.0.1' || ip === '::1')) {
        dns.setServers(['1.1.1.1', '8.8.8.8']);
      }
    }

    const opts: ConnectOptions = {
      dbName: env.mongodbDbName,
      autoIndex: !env.isProduction,
      bufferCommands: false,
      maxPoolSize: 5,
      minPoolSize: 0,
      maxIdleTimeMS: 10000,
      serverSelectionTimeoutMS: 5000,
    };

    cache.promise = mongoose.connect(env.mongodbUrl, opts).then((mongooseInstance) => {
      // Attach Vercel lifecycle cleanup once so suspended Fluid Compute instances release idle sockets.
      if (env.isVercel && !cache.poolAttached) {
        const nativeClient = mongooseInstance.connection.getClient();
        if (nativeClient) {
          attachDatabasePool(nativeClient);
          cache.poolAttached = true;
        }
      }
      return mongooseInstance;
    });
  }

  try {
    cache.conn = await cache.promise;
  } catch (err) {
    cache.promise = null;
    cache.conn = null;
    throw err;
  }

  return cache.conn;
}

/**
 * Closes the Mongoose connection cleanly for CLI scripts and test teardown.
 */
export async function dbDisconnect(): Promise<void> {
  cache.promise = null;
  cache.conn = null;
  cache.poolAttached = false;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
