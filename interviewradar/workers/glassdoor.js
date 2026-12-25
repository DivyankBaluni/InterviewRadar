import puppeteer from 'puppeteer';
import { supabase }       from '../backend/src/db/supabase.js';
import { validateQuestion, deduplicateQuestion } from '../backend/src/services/ai.js';
import { incrementScrapeCounter } from '../backend/src/services/cache.js';
import { logger } from '../backend/src/lib/logger.js';

const GLASSDOOR_URL = 'https://www.glassdoor.com/Interview/index.htm';

/**
 * Glassdoor scraper — requires Puppeteer with stealth plugin in production.
 * Install: npm i puppeteer-extra puppeteer-extra-plugin-stealth
 */
export async function scrapeGlassdoor({ role, domain, company }) {
  logger.info({ event: 'glassdoor_scrape_start', role, domain, company });
  await incrementScrapeCounter('glassdoor');

  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page    = await browser.newPage();

  await page.setUserAgent(
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/124.0 Safari/537.36'
  );

  let ingested = 0;
  try {
    // Build search URL
    const query   = encodeURIComponent(`${company ?? ''} ${role} ${domain} interview questions`.trim());
    const url     = `${GLASSDOOR_URL}?searchKeyword=${query}`;
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30_000 });

    // Extract question text from Glassdoor cards
    const candidates = await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('[data-test="interview-question"]'));
      return cards.map((c) => c.innerText?.trim()).filter(Boolean);
    });

    const { data: existing } = await supabase
      .from('questions').select('text').contains('target_role', [role]).limit(200);
    const existingTexts = existing?.map((q) => q.text) ?? [];

    for (const raw of candidates.slice(0, 40)) {
      const validation = await validateQuestion(raw).catch(() => ({ valid: false }));
      if (!validation.valid) continue;

      const isDupe = await deduplicateQuestion(validation.normalized, existingTexts).catch(() => false);
      if (isDupe) continue;

      const { error } = await supabase.from('questions').insert({
        text:            validation.normalized,
        category:        validation.category,
        difficulty:      validation.difficulty,
        target_role:     [role],
        company_tags:    company ? [company] : [],
        source:          'glassdoor',
        source_url:      url,
        scraped_at:      new Date().toISOString(),
        freshness_score: 96,
        is_active:       true,
        flag_count:      0,
      });

      if (!error) { existingTexts.push(validation.normalized); ingested++; }
    }
  } finally {
    await browser.close();
  }

  logger.info({ event: 'glassdoor_scrape_done', ingested });
  return { ingested };
}
