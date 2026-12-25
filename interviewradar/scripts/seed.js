/**
 * Seed script — inserts 30 sample questions for local development.
 * Usage: node scripts/seed.js
 */
import 'dotenv/config';
import { supabase } from '../backend/src/db/supabase.js';
import { logger }   from '../backend/src/lib/logger.js';

const SEEDS = [
  { text: 'Implement a function to detect a cycle in a linked list. Explain time and space complexity.', category: 'DSA', difficulty: 'Easy', target_role: ['SDE'], company_tags: ['Amazon', 'Microsoft'] },
  { text: 'Design a distributed job scheduler (like cron) that can handle millions of jobs with at-least-once execution guarantees.', category: 'System Design', difficulty: 'Hard', target_role: ['SDE-2'], company_tags: ['Google', 'Uber'] },
  { text: 'Describe a situation where you had to deliver under an extremely tight deadline. How did you decide what to cut?', category: 'Behavioral', difficulty: 'Medium', target_role: ['SDE', 'SDE-2'], company_tags: [] },
  { text: 'Find the kth largest element in an unsorted array in O(n) average time.', category: 'DSA', difficulty: 'Medium', target_role: ['SDE', 'SDE-2'], company_tags: ['Meta', 'Amazon'] },
  { text: 'Design Instagram Stories — focus on storage, CDN, and real-time expiration.', category: 'System Design', difficulty: 'Medium', target_role: ['SDE-2'], company_tags: ['Meta'] },
  { text: 'Write a SQL query to find users who have made purchases in every month of 2025.', category: 'SQL', difficulty: 'Hard', target_role: ['DS', 'SDE'], company_tags: ['Stripe'] },
  { text: 'How would you prioritize features for a B2B product when enterprise clients and SMB clients have conflicting needs?', category: 'Product', difficulty: 'Medium', target_role: ['PM'], company_tags: ['Salesforce'] },
  { text: 'Given a matrix of 0s and 1s, find the largest rectangle of all 1s.', category: 'DSA', difficulty: 'Hard', target_role: ['SDE', 'SDE-2'], company_tags: ['Google'] },
  { text: 'Design a feature flag system that supports A/B testing with user-level targeting and instant rollout/rollback.', category: 'System Design', difficulty: 'Medium', target_role: ['SDE-2'], company_tags: ['Netflix', 'Airbnb'] },
  { text: 'Tell me about a time you had to learn a completely new technology stack under pressure. What was your approach?', category: 'Behavioral', difficulty: 'Easy', target_role: ['SDE', 'SDE-2'], company_tags: [] },
  { text: 'Implement trie insert, search, and startsWith operations.', category: 'DSA', difficulty: 'Medium', target_role: ['SDE'], company_tags: ['Google', 'Microsoft'] },
  { text: 'Design a type-ahead search system like Google Suggest handling 10k queries/second.', category: 'System Design', difficulty: 'Hard', target_role: ['SDE-2'], company_tags: ['Google'] },
  { text: 'Write SQL to calculate 7-day rolling average revenue per user.', category: 'SQL', difficulty: 'Medium', target_role: ['DS'], company_tags: ['Stripe', 'Airbnb'] },
  { text: 'You shipped a feature that caused a 15% drop in a key metric. Walk me through your response.', category: 'Behavioral', difficulty: 'Medium', target_role: ['PM', 'SDE-2'], company_tags: [] },
  { text: 'Implement merge k sorted linked lists efficiently.', category: 'DSA', difficulty: 'Hard', target_role: ['SDE', 'SDE-2'], company_tags: ['Amazon', 'Meta'] },
  { text: 'Design a collaborative document editing system (like Google Docs) — focus on conflict resolution.', category: 'System Design', difficulty: 'Hard', target_role: ['SDE-2'], company_tags: ['Google', 'Notion'] },
  { text: 'How do you decide when a machine learning model is good enough to ship?', category: 'ML', difficulty: 'Medium', target_role: ['DS'], company_tags: ['Meta', 'OpenAI'] },
  { text: 'Given a list of intervals, merge overlapping ones.', category: 'DSA', difficulty: 'Easy', target_role: ['SDE'], company_tags: ['Microsoft', 'Uber'] },
  { text: 'Design a payment processing system. How do you ensure exactly-once semantics?', category: 'System Design', difficulty: 'Hard', target_role: ['SDE-2'], company_tags: ['Stripe', 'PayPal'] },
  { text: 'How would you measure the success of a new onboarding flow 30 days after launch?', category: 'Product', difficulty: 'Easy', target_role: ['PM'], company_tags: ['Airbnb', 'LinkedIn'] },
  { text: 'Serialize and deserialize a binary tree.', category: 'DSA', difficulty: 'Medium', target_role: ['SDE', 'SDE-2'], company_tags: ['Meta', 'Amazon'] },
  { text: 'Design a Content Delivery Network from scratch.', category: 'System Design', difficulty: 'Hard', target_role: ['SDE-2'], company_tags: ['Netflix', 'Cloudflare'] },
  { text: 'Find the longest substring without repeating characters.', category: 'DSA', difficulty: 'Easy', target_role: ['SDE'], company_tags: ['Apple', 'Amazon'] },
  { text: 'Explain the bias-variance tradeoff and how you would address high bias in a model.', category: 'ML', difficulty: 'Medium', target_role: ['DS'], company_tags: ['Google', 'OpenAI'] },
  { text: 'Tell me about a project where you had to influence without authority.', category: 'Behavioral', difficulty: 'Hard', target_role: ['SDE-2', 'PM'], company_tags: [] },
  { text: 'Design a real-time leaderboard system for a mobile game with 50M daily active users.', category: 'System Design', difficulty: 'Medium', target_role: ['SDE', 'SDE-2'], company_tags: ['Niantic', 'Riot'] },
  { text: 'Write SQL to find the second highest salary in each department.', category: 'SQL', difficulty: 'Easy', target_role: ['DS', 'SDE'], company_tags: ['Amazon'] },
  { text: 'Implement a min-stack that supports push, pop, top, and retrieving the minimum in O(1).', category: 'DSA', difficulty: 'Easy', target_role: ['SDE'], company_tags: ['Google', 'Meta'] },
  { text: 'How would you design an ML pipeline to detect fraudulent transactions in real time?', category: 'ML', difficulty: 'Hard', target_role: ['DS'], company_tags: ['Stripe', 'PayPal'] },
  { text: 'A key microservice is throwing 500 errors in production. Walk me through your debugging process.', category: 'Behavioral', difficulty: 'Medium', target_role: ['SDE', 'SDE-2'], company_tags: [] },
];

async function seed() {
  logger.info({ event: 'seed_start', count: SEEDS.length });

  const rows = SEEDS.map((q) => ({
    ...q,
    source:          'manual',
    scraped_at:      new Date().toISOString(),
    freshness_score: 95,
    is_active:       true,
    flag_count:      0,
  }));

  const { error } = await supabase.from('questions').insert(rows);
  if (error) { logger.error({ event: 'seed_fail', err: error.message }); process.exit(1); }

  logger.info({ event: 'seed_done', inserted: rows.length });
}

seed();
