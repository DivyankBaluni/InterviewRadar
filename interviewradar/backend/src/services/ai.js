import Anthropic from '@anthropic-ai/sdk';
import { logger } from '../lib/logger.js';

const apiKey = process.env.ANTHROPIC_API_KEY;
const hasAnthropic = Boolean(apiKey && !apiKey.startsWith('sk-ant-...'));
const client = hasAnthropic ? new Anthropic({ apiKey }) : null;
const MODEL  = 'claude-sonnet-4-6';

const parseJSON = (text) => {
  const clean = text.replace(/```[a-z]*/g, '').replace(/```/g, '').trim();
  return JSON.parse(clean);
};

// ─── Local fallback generators (when ANTHROPIC_API_KEY is not configured) ─────

function buildFallbackQuestions({ role, domain, company, difficulty, count = 6 }) {
  const co = company ? ` at ${company}` : '';
  const diffMap = { Entry: 'Easy', Mid: 'Medium', Senior: 'Hard' };
  const baseDiff = diffMap[difficulty] ?? 'Medium';

  const poolByRole = {
    PM: [
      {
        category: 'Product',
        difficulty: baseDiff,
        text: `You are leading ${domain} product strategy${co}. How would you prioritize three competing roadmap initiatives with limited engineering bandwidth?`,
        hint: 'Use a structured framework like RICE and tie priorities to North Star metrics.',
      },
      {
        category: 'Product',
        difficulty: baseDiff,
        text: `Daily active users for a core ${domain} feature dropped 12% week-over-week${co}. Walk through how you would diagnose the root cause.`,
        hint: 'Segment by platform, geography, cohort, and recent releases before forming hypotheses.',
      },
      {
        category: 'Behavioral',
        difficulty: 'Medium',
        text: 'Tell me about a time you had to push back on a senior stakeholder request with data. What was the outcome?',
        hint: 'Focus on alignment around shared user/business goals rather than winning an argument.',
      },
      {
        category: 'SQL',
        difficulty: baseDiff,
        text: 'Write a SQL query to compute 7-day user retention cohorts from an events(user_id, event_date) table.',
        hint: 'Find each user’s first active date, then join against activity 7 days later.',
      },
      {
        category: 'System Design',
        difficulty: 'Medium',
        text: `Design an experimentation / A-B testing platform for ${domain} launches${co}. What guardrails would you include?`,
        hint: 'Cover randomization units, sample ratio mismatch, and guardrail metrics.',
      },
      {
        category: 'Behavioral',
        difficulty: 'Easy',
        text: 'Describe a product launch that did not go as planned. What did you learn and change afterward?',
        hint: 'Own the mistake clearly and highlight concrete process improvements.',
      },
    ],
    DS: [
      {
        category: 'ML',
        difficulty: baseDiff,
        text: `How would you design and evaluate a real-time ${domain} prediction model${co} under strict latency and class-imbalance constraints?`,
        hint: 'Discuss PR-AUC vs ROC-AUC, online feature freshness, and calibration.',
      },
      {
        category: 'SQL',
        difficulty: baseDiff,
        text: 'Write a SQL query to find the top 3 highest-revenue products per region over the last 30 days.',
        hint: 'Aggregate revenue in a CTE and rank with DENSE_RANK() OVER (PARTITION BY region ...).',
      },
      {
        category: 'DSA',
        difficulty: 'Medium',
        text: 'Given a stream of floating-point numbers, design a data structure to return the running median in O(log n) per insertion.',
        hint: 'Maintain a max-heap for the lower half and a min-heap for the upper half.',
      },
      {
        category: 'ML',
        difficulty: 'Hard',
        text: 'Explain the bias-variance tradeoff and how you diagnose data drift vs concept drift in production.',
        hint: 'Compare feature distribution shifts (PSI/KL) against label/residual degradation.',
      },
      {
        category: 'Behavioral',
        difficulty: 'Medium',
        text: 'Tell me about a time a model performed great offline but failed in an online A/B test. How did you debug it?',
        hint: 'Check training-serving skew, leakage, and proxy metric misalignment.',
      },
      {
        category: 'System Design',
        difficulty: 'Medium',
        text: `Design a feature store supporting both batch training and low-latency online inference for ${domain}${co}.`,
        hint: 'Explain offline/online parity, point-in-time joins, and TTL/caching.',
      },
    ],
  };

  const defaultPool = [
    {
      category: 'DSA',
      difficulty: difficulty === 'Entry' ? 'Easy' : 'Medium',
      text: `Given an array of integers and a target sum, return indices of all unique pairs summing to target. What are the time and space complexities?`,
      hint: 'Compare hash map O(n) time / O(n) space against sorting + two pointers.',
    },
    {
      category: 'DSA',
      difficulty: difficulty === 'Senior' ? 'Hard' : 'Medium',
      text: 'Implement an LRU Cache with O(1) average time complexity for both get(key) and put(key, value) operations.',
      hint: 'Pair a hash map with a doubly linked list to track recency in O(1).',
    },
    {
      category: 'System Design',
      difficulty: baseDiff,
      text: `Design a scalable ${domain} service${co} (e.g., distributed rate limiter or URL shortener) handling 100k+ requests/sec.`,
      hint: 'Clarify requirements, estimate QPS/storage, and discuss partitioning, caching, and failure modes.',
    },
    {
      category: 'System Design',
      difficulty: difficulty === 'Entry' ? 'Medium' : 'Hard',
      text: `How would you design a real-time notification and activity feed pipeline for a ${domain} platform${co}?`,
      hint: 'Contrast fan-out on write vs fan-out on read and explain backpressure handling.',
    },
    {
      category: 'Behavioral',
      difficulty: 'Medium',
      text: 'Tell me about a time you disagreed with a technical decision on your team. How did you resolve it?',
      hint: 'Use STAR: focus on trade-offs, benchmarks/evidence, and team alignment.',
    },
    {
      category: 'SQL',
      difficulty: 'Medium',
      text: 'Write a SQL query to identify users who placed orders in at least 3 consecutive months.',
      hint: 'Use DENSE_RANK() or LAG() over distinct user-month pairs.',
    },
  ];

  const chosen = poolByRole[role] ?? defaultPool;
  return chosen.slice(0, count).map((q, idx) => ({
    id: `q${idx + 1}`,
    text: q.text,
    category: q.category,
    difficulty: q.difficulty,
    hint: q.hint,
    freshness_score: 95 - idx * 2,
  }));
}

function buildFallbackEvaluation({ question, category, answer }) {
  const words = answer.trim().split(/\s+/).filter(Boolean).length;
  const isNonTech = category === 'Behavioral' || category === 'Product';
  const hasStructure = isNonTech
    ? /situation|task|action|result|first|then|because|metric|impact|team|stakeholder/i.test(answer)
    : /first|second|then|step|because|trade-?off|complexity|edge|o\(/i.test(answer);
  const hasEdgeCases = isNonTech
    ? /risk|trade-?off|conflict|learn|metric|outcome|percent|%|user|constraint/i.test(answer)
    : /edge|null|empty|overflow|fail|timeout|duplicate|concurrency|scale/i.test(answer);

  const correctness = Math.min(40, Math.max(12, Math.round(16 + Math.min(words, 80) * 0.25 + (hasStructure ? 4 : 0))));
  const clarity     = Math.min(25, Math.max(8,  Math.round(10 + Math.min(words, 60) * 0.18 + (hasStructure ? 4 : 0))));
  const edgeCases   = Math.min(20, Math.max(5,  Math.round(6  + (hasEdgeCases ? 9 : 2) + Math.min(words, 50) * 0.08)));
  const reasoning   = Math.min(15, Math.max(5,  Math.round(6  + (hasStructure ? 6 : 2) + Math.min(words, 40) * 0.05)));
  const total       = correctness + clarity + edgeCases + reasoning;

  const improvements = [];
  if (!hasEdgeCases) {
    improvements.push(
      isNonTech
        ? `Include concrete metrics, outcomes, or trade-offs to ground this ${category} answer.`
        : `Explicitly call out edge cases (e.g., empty inputs, failures, or scale limits) for this ${category} question.`
    );
  }
  if (words < 35) {
    improvements.push(
      isNonTech
        ? 'Expand your story with specific actions you personally took and measurable results.'
        : 'Expand your explanation with concrete steps, complexity/trade-off numbers, and why you chose this approach.'
    );
  } else {
    improvements.push(
      isNonTech
        ? 'Highlight what you would do differently next time or how you aligned stakeholders.'
        : 'Quantify key trade-offs (latency, memory, or operational complexity) to make your answer interview-ready.'
    );
  }

  return {
    score_correctness: correctness,
    score_clarity: clarity,
    score_edge_cases: edgeCases,
    score_reasoning: reasoning,
    total,
    strength: hasStructure
      ? 'You communicated a structured approach and addressed the core prompt clearly.'
      : 'You addressed the core question directly with a concise initial answer.',
    improvements,
    follow_up: total < 85
      ? (isNonTech
          ? 'Looking back, what measurable impact did your decision have, and what would you do differently?'
          : `How would your approach to "${question?.slice(0, 70) ?? 'this problem'}..." change if traffic or input size grew 100x?`)
      : null,
  };
}

// ─── Generate mock interview questions ────────────────────────────────────────
export async function generateInterviewQuestions({ role, domain, company, difficulty, count = 6 }) {
  if (!client) {
    logger.info({ event: 'ai_fallback_questions', role, domain, difficulty });
    return buildFallbackQuestions({ role, domain, company, difficulty, count });
  }

  const companyCtx = company ? ` at ${company}` : '';
  const prompt = `Generate exactly ${count} realistic interview questions for a ${role} candidate specializing in ${domain}${companyCtx} at ${difficulty} level.

Mix the categories proportionally:
- DSA (algorithmic / data structures): 2 questions
- System Design: 1–2 questions
- Behavioral: 1–2 questions
- SQL / Product / ML: 0–1 (if relevant to ${domain})

Return ONLY a JSON array. Each element must have exactly:
{
  "id": "q1" (q1 through q${count}),
  "text": "<the full realistic question — be specific, as an interviewer would actually ask it>",
  "category": "DSA" | "System Design" | "Behavioral" | "SQL" | "Product" | "ML",
  "difficulty": "Easy" | "Medium" | "Hard",
  "hint": "<a one-sentence hint that nudges without giving away the answer>"
}`;

  const msg = await client.messages.create({
    model: MODEL,
    max_tokens: 2000,
    system: 'You are an expert technical interviewer. Return only valid JSON arrays, no markdown, no preamble.',
    messages: [{ role: 'user', content: prompt }],
  });

  return parseJSON(msg.content[0].text).map((q, idx) => ({
    ...q,
    freshness_score: q.freshness_score ?? (96 - idx * 2),
  }));
}

// ─── Validate + categorize a scraped question candidate ───────────────────────
export async function validateQuestion(rawText) {
  if (!client) {
    const looksValid = typeof rawText === 'string' && rawText.trim().length > 20;
    return looksValid
      ? { valid: true, normalized: rawText.trim(), category: 'DSA', difficulty: 'Medium' }
      : { valid: false };
  }

  const prompt = `Determine if the following text is a genuine interview question (not noise, commentary, or meta-discussion).

Text: "${rawText}"

If it IS a genuine interview question, respond with JSON:
{
  "valid": true,
  "normalized": "<the question, cleaned up and normalized>",
  "category": "DSA" | "System Design" | "Behavioral" | "SQL" | "Product" | "ML",
  "difficulty": "Easy" | "Medium" | "Hard"
}

If it is NOT a genuine question:
{ "valid": false }`;

  const msg = await client.messages.create({
    model: MODEL,
    max_tokens: 400,
    system: 'Return only valid JSON. No markdown.',
    messages: [{ role: 'user', content: prompt }],
  });

  return parseJSON(msg.content[0].text);
}

// ─── Evaluate a candidate's answer ───────────────────────────────────────────
export async function evaluateAnswer({ question, category, difficulty, answer, role }) {
  if (!client) {
    logger.info({ event: 'ai_fallback_eval', category, difficulty });
    return buildFallbackEvaluation({ question, category, difficulty, answer, role });
  }

  const prompt = `You are a senior ${role} interviewer. Evaluate the candidate's answer fairly and honestly.

Question (${category}, ${difficulty}): ${question}

Candidate's answer:
${answer}

Score on these four rubric dimensions:
- Correctness (0–40):       Technical/factual accuracy and completeness
- Clarity (0–25):           Structure, communication quality, conciseness
- Edge cases (0–20):        Coverage of edge cases, error handling, constraints
- Reasoning (0–15):         Systematic thought process, trade-off articulation

Return a JSON object with exactly these fields:
{
  "score_correctness": <integer 0-40>,
  "score_clarity":     <integer 0-25>,
  "score_edge_cases":  <integer 0-20>,
  "score_reasoning":   <integer 0-15>,
  "total":             <sum of above, 0-100>,
  "strength":          "<one specific thing the candidate did well — 1 sentence>",
  "improvements":      ["<actionable suggestion 1>", "<actionable suggestion 2>"],
  "follow_up":         "<a contextual follow-up question to probe deeper, or null if the answer was thorough>"
}`;

  const start = Date.now();
  const msg = await client.messages.create({
    model: MODEL,
    max_tokens: 800,
    system: 'You are a fair, experienced technical interviewer. Return only valid JSON.',
    messages: [{ role: 'user', content: prompt }],
  });

  logger.info({ event: 'ai_eval', latency_ms: Date.now() - start });
  return parseJSON(msg.content[0].text);
}

// ─── Deduplicate: check if two questions are the same ────────────────────────
export async function deduplicateQuestion(newText, existingTexts) {
  if (!existingTexts.length) return false;
  if (!client) {
    const norm = newText.trim().toLowerCase();
    return existingTexts.some((t) => t.trim().toLowerCase() === norm);
  }

  const prompt = `Is the following new question semantically identical (i.e., asking the same thing) to ANY of the existing questions?

New question: "${newText}"

Existing questions:
${existingTexts.map((t, i) => `${i + 1}. "${t}"`).join('\n')}

Return JSON: { "is_duplicate": true | false }`;

  const msg = await client.messages.create({
    model: MODEL,
    max_tokens: 100,
    system: 'Return only valid JSON.',
    messages: [{ role: 'user', content: prompt }],
  });

  const { is_duplicate } = parseJSON(msg.content[0].text);
  return is_duplicate;
}
