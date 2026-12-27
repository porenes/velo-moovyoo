import { makeHandler } from '../lib/handler.js';
import { blobStore } from '../lib/blob.js';
const handler = makeHandler({ store: blobStore, vaults: process.env.COFFRES || '', origins: ['https://porenes.github.io'] });
export const GET = handler, PUT = handler, OPTIONS = handler;
