import { Redis } from '@upstash/redis';
import { logger } from '../lib/logger.js';

const url   = process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN;
const hasRedis = Boolean(url && token && !url.includes('<id>') && !token.startsWith('A...'));

const redis = hasRedis ? new Redis({ url, token }) : null;
const memoryCache = new Map();

const QUESTION_TTL = 6 * 3600; // 6 hours

// ─── Question pool cache ──────────────────────────────────────────────────────

/**
 * Cache key format: questions:{role}:{domain}:{difficulty}
 */
function questionKey(role, domain, difficulty) {
  return `questions:${role}:${domain}:${difficulty}`;
}

export async function getCachedQuestions(role, domain, difficulty) {
  const key = questionKey(role, domain, difficulty);
  if (!redis) {
    const entry = memoryCache.get(key);
    if (!entry || entry.expiresAt < Date.now()) return null;
    return entry.value;
  }
  try {
    const raw = await redis.get(key);
    if (!raw) return null;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch (err) {
    logger.warn({ event: 'cache_miss', err: err.message });
    return null;
  }
}

export async function setCachedQuestions(role, domain, difficulty, questions) {
  const key = questionKey(role, domain, difficulty);
  if (!redis) {
    memoryCache.set(key, { value: questions, expiresAt: Date.now() + QUESTION_TTL * 1000 });
    return;
  }
  try {
    await redis.setex(key, QUESTION_TTL, JSON.stringify(questions));
  } catch (err) {
    logger.warn({ event: 'cache_write_fail', err: err.message });
  }
}

export async function invalidateQuestionCache(role, domain, difficulty) {
  const key = questionKey(role, domain, difficulty);
  if (!redis) {
    memoryCache.delete(key);
    return;
  }
  try {
    await redis.del(key);
  } catch (err) {
    logger.warn({ event: 'cache_del_fail', err: err.message });
  }
}

// ─── Rate-limit counters ──────────────────────────────────────────────────────

export async function incrementScrapeCounter(source) {
  const key = `scrape:count:${source}:${new Date().toISOString().slice(0, 10)}`;
  if (!redis) {
    memoryCache.set(key, { value: (memoryCache.get(key)?.value ?? 0) + 1, expiresAt: Date.now() + 86400 * 2000 });
    return;
  }
  try {
    await redis.incr(key);
    await redis.expire(key, 86400 * 2);
  } catch (err) {
    logger.warn({ event: 'counter_fail', err: err.message });
  }
}

// ─── Generic helpers ──────────────────────────────────────────────────────────

export { redis };
