/* Chooses where pending sign-ins and rate limits live: process memory, or the Redis that
   BEETLE_DESIGN_REDIS_URL names, which must answer before the backend starts. */
import { memoryState } from '../adapters/transient/memory-state.js';
import { connectRedis, type RedisCheck } from '../adapters/transient/redis-client.js';
import { redisState } from '../adapters/transient/redis-state.js';
import type { TransientState } from '../ports/transient-state.js';
import type { Config } from './config.js';

/** The transient state for this configuration. Throws, naming the setting, the host and the error
    code, when Redis cannot be reached after a bounded retry. */
export async function openTransientState(
  config: Pick<Config, 'redis'>,
  now: () => number = Date.now,
  check?: RedisCheck,
): Promise<TransientState> {
  if (!config.redis) return memoryState(now);
  const connection = await connectRedis(config.redis, check);
  return redisState({ connection, settings: config.redis, now });
}
