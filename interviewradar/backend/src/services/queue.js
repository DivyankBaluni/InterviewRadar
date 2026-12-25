import { Queue } from 'bullmq';
import { logger } from '../lib/logger.js';

// BullMQ requires a TCP Redis URL (redis:// or rediss://), not Upstash REST URL
const redisUrl = process.env.REDIS_URL;

function parseRedisConnection(urlStr) {
  if (!urlStr) return null;
  try {
    const u = new URL(urlStr);
    return {
      host: u.hostname,
      port: Number(u.port || 6379),
      password: u.password || undefined,
      username: u.username || undefined,
      tls: u.protocol === 'rediss:' ? {} : undefined,
      maxRetriesPerRequest: null,
    };
  } catch {
    return null;
  }
}

const connection = parseRedisConnection(redisUrl);

// ─── Scraper queues ───────────────────────────────────────────────────────────
export const redditQueue    = connection ? new Queue('scrape_reddit',    { connection }) : null;
export const twitterQueue   = connection ? new Queue('scrape_twitter',   { connection }) : null;
export const glassdoorQueue = connection ? new Queue('scrape_glassdoor', { connection }) : null;

// ─── Validation queue ─────────────────────────────────────────────────────────
export const validateQueue  = connection
  ? new Queue('validate_questions', {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      },
    })
  : null;

// ─── Dispatch a scrape job ────────────────────────────────────────────────────
export async function enqueueScrape(source, { role, domain, company = null }) {
  const queues = {
    reddit:    redditQueue,
    twitter:   twitterQueue,
    glassdoor: glassdoorQueue,
  };
  const q = queues[source];
  if (!q) {
    if (!connection) {
      logger.warn({ event: 'queue_disabled', source, reason: 'REDIS_URL not configured' });
      return { id: `noop-${source}-${Date.now()}` };
    }
    throw new Error(`Unknown scrape source: ${source}`);
  }
  return q.add(`${source}:${role}:${domain}`, { role, domain, company }, {
    jobId: `${source}:${role}:${domain}:${Date.now()}`,
  });
}

// ─── Dispatch a re-validation job (triggered when flag_count >= 3) ────────────
export async function enqueueRevalidation(questionId) {
  if (!validateQueue) {
    logger.warn({ event: 'revalidate_queue_disabled', questionId });
    return null;
  }
  return validateQueue.add('revalidate', { questionId, triggered: 'flag' }, {
    priority: 1,
    attempts: 3,
    backoff: { type: 'exponential', delay: 2000 },
  });
}
