import 'dotenv/config';
import { Worker } from 'bullmq';
import { scrapeReddit }       from './reddit.js';
import { scrapeGlassdoor }    from './glassdoor.js';
import { revalidateQuestion } from './validator.js';
import { logger }             from '../backend/src/lib/logger.js';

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
if (!connection) {
  logger.error({ event: 'workers_abort', reason: 'REDIS_URL is required to run BullMQ workers' });
  process.exit(1);
}

// ─── Reddit scraper worker ────────────────────────────────────────────────────
const redditWorker = new Worker(
  'scrape_reddit',
  async (job) => {
    logger.info({ event: 'job_start', queue: 'scrape_reddit', jobId: job.id });
    return scrapeReddit(job.data);
  },
  {
    connection,
    concurrency: 1,
    limiter: { max: 1, duration: 10_000 },
  }
);

// ─── Glassdoor scraper worker ─────────────────────────────────────────────────
const glassdoorWorker = new Worker(
  'scrape_glassdoor',
  async (job) => {
    logger.info({ event: 'job_start', queue: 'scrape_glassdoor', jobId: job.id });
    return scrapeGlassdoor(job.data);
  },
  { connection, concurrency: 1 }
);

// ─── Validation worker ────────────────────────────────────────────────────────
const validateWorker = new Worker(
  'validate_questions',
  async (job) => {
    logger.info({ event: 'job_start', queue: 'validate_questions', jobId: job.id });
    return revalidateQuestion(job.data);
  },
  { connection, concurrency: 3 }
);

// ─── Event handlers ───────────────────────────────────────────────────────────
for (const [name, worker] of [
  ['reddit', redditWorker],
  ['glassdoor', glassdoorWorker],
  ['validate', validateWorker],
]) {
  worker.on('completed', (job, result) =>
    logger.info({ event: 'job_done', queue: name, jobId: job.id, result })
  );
  worker.on('failed', (job, err) =>
    logger.error({ event: 'job_failed', queue: name, jobId: job?.id, err: err.message })
  );
  worker.on('error', (err) =>
    logger.error({ event: 'worker_error', queue: name, err: err.message })
  );
}

logger.info({ event: 'workers_started', queues: ['scrape_reddit', 'scrape_glassdoor', 'validate_questions'] });

// Graceful shutdown
process.on('SIGTERM', async () => {
  logger.info('SIGTERM — draining workers');
  await Promise.all([redditWorker.close(), glassdoorWorker.close(), validateWorker.close()]);
  process.exit(0);
});
