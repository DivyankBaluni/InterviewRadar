import axios from 'axios';
import { supabase }       from '../backend/src/db/supabase.js';
import { validateQuestion, deduplicateQuestion } from '../backend/src/services/ai.js';
import { incrementScrapeCounter }                from '../backend/src/services/cache.js';
import { logger }                                from '../backend/src/lib/logger.js';

const SUBREDDITS = [
  'cscareerquestions',
  'ExperiencedDevs',
  'leetcode',
  'MachineLearning',
  'ProductManagement',
  'dataengineering',
];

const REDDIT_PATTERNS = [
  /got asked (?:this|about|to|the following)[:\s]+(.*?\?)/gi,
  /interview question[:\s]+(.*?\?)/gi,
  /they asked (?:me|us)[:\s]+(.*?\?)/gi,
  /on-site question[:\s]+(.*?\?)/gi,
  /technical screen[:\s]+(.*?\?)/gi,
];

// ─── Main scraper logic ───────────────────────────────────────────────────────

async function getRedditToken() {
  const res = await axios.post(
    'https://www.reddit.com/api/v1/access_token',
    'grant_type=client_credentials',
    {
      auth: {
        username: process.env.REDDIT_CLIENT_ID,
        password: process.env.REDDIT_CLIENT_SECRET,
      },
      headers: {
        'User-Agent': process.env.REDDIT_USER_AGENT ?? 'InterviewRadar/1.0',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    }
  );
  return res.data.access_token;
}

async function fetchSubredditPosts(token, subreddit, limit = 25) {
  const res = await axios.get(
    `https://oauth.reddit.com/r/${subreddit}/new.json?limit=${limit}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        'User-Agent':  process.env.REDDIT_USER_AGENT ?? 'InterviewRadar/1.0',
      },
    }
  );
  return res.data.data.children.map((c) => c.data);
}

function extractCandidates(post) {
  const fullText = `${post.title} ${post.selftext}`;
  const found    = [];
  for (const pattern of REDDIT_PATTERNS) {
    let m;
    while ((m = pattern.exec(fullText)) !== null) {
      const candidate = m[1]?.trim();
      if (candidate && candidate.length > 20 && candidate.length < 600) {
        found.push(candidate);
      }
    }
    pattern.lastIndex = 0;
  }
  return found;
}

function inferRole(post) {
  const text = (post.title + ' ' + post.selftext).toLowerCase();
  if (text.includes('product manager') || text.includes(' pm ')) return ['PM'];
  if (text.includes('data science') || text.includes('machine learning')) return ['DS'];
  if (text.includes('senior') || text.includes('staff')) return ['SDE-2', 'SDE'];
  return ['SDE'];
}

/**
 * Main export — called by the BullMQ worker.
 * @param {{ role: string, domain: string, company: string | null }} jobData
 */
export async function scrapeReddit({ role, domain, company }) {
  logger.info({ event: 'reddit_scrape_start', role, domain });
  await incrementScrapeCounter('reddit');

  const token = await getRedditToken();

  // Fetch existing questions to deduplicate
  const { data: existing } = await supabase
    .from('questions')
    .select('text')
    .contains('target_role', [role])
    .limit(200);
  const existingTexts = existing?.map((q) => q.text) ?? [];

  let ingested = 0;

  for (const subreddit of SUBREDDITS) {
    try {
      const posts = await fetchSubredditPosts(token, subreddit, 50);

      for (const post of posts) {
        const candidates = extractCandidates(post);

        for (const raw of candidates) {
          // AI validation
          const validation = await validateQuestion(raw).catch(() => ({ valid: false }));
          if (!validation.valid) continue;

          // Deduplication
          const isDupe = await deduplicateQuestion(validation.normalized, existingTexts).catch(() => false);
          if (isDupe) continue;

          // Infer company tags from post
          const companyTags = [];
          const postText    = post.title.toLowerCase();
          for (const co of ['google', 'meta', 'amazon', 'microsoft', 'apple', 'netflix', 'stripe', 'uber', 'airbnb']) {
            if (postText.includes(co)) companyTags.push(co.charAt(0).toUpperCase() + co.slice(1));
          }
          if (company && !companyTags.includes(company)) companyTags.push(company);

          // Insert into Supabase
          const { error } = await supabase.from('questions').insert({
            text:            validation.normalized,
            category:        validation.category,
            difficulty:      validation.difficulty,
            target_role:     inferRole(post),
            company_tags:    companyTags,
            source:          'reddit',
            source_url:      `https://reddit.com${post.permalink}`,
            scraped_at:      new Date().toISOString(),
            freshness_score: 98,
            is_active:       true,
            flag_count:      0,
          });

          if (!error) {
            existingTexts.push(validation.normalized);
            ingested++;
          }
        }
      }

      // Polite delay between subreddit requests
      await new Promise((r) => setTimeout(r, 1200));
    } catch (err) {
      logger.warn({ event: 'subreddit_fail', subreddit, err: err.message });
    }
  }

  logger.info({ event: 'reddit_scrape_done', role, domain, ingested });
  return { ingested };
}
