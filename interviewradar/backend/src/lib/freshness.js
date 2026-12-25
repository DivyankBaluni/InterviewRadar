/**
 * Compute freshness score using exponential decay.
 * 100 * exp(-λ * days_since_scraped)
 * λ = 0.03 → 50% score at ~23 days, ~5% at ~100 days
 */
export function computeFreshness(scrapedAt, lambda = 0.03) {
  const days = (Date.now() - new Date(scrapedAt).getTime()) / 86_400_000;
  return Math.round(Math.max(0, 100 * Math.exp(-lambda * days)));
}

/**
 * Update freshness scores for a batch of questions.
 * Returns the updated rows.
 */
export function applyFreshnessScores(questions) {
  return questions.map((q) => ({
    ...q,
    freshness_score: computeFreshness(q.scraped_at),
  }));
}

/**
 * Sort questions by freshness score descending, then by difficulty
 * weight based on the user's calibration profile.
 *
 * @param {Array}  questions
 * @param {number} avgScore  User's historical average (0–100)
 */
export function rankQuestions(questions, avgScore = 60) {
  // Difficulty weights based on user's skill level
  const weights =
    avgScore >= 80 ? { Hard: 3, Medium: 1.5, Easy: 0.5 }  // challenge them
  : avgScore >= 50 ? { Hard: 1, Medium: 2,   Easy: 1.5  } // balanced
  :                  { Hard: 0.5, Medium: 1.5, Easy: 3  }; // build confidence

  return [...questions].sort((a, b) => {
    const scoreA = a.freshness_score * (weights[a.difficulty] ?? 1);
    const scoreB = b.freshness_score * (weights[b.difficulty] ?? 1);
    return scoreB - scoreA;
  });
}

/**
 * Label for display in the UI.
 */
export function freshnessLabel(score) {
  if (score >= 85) return 'Hot';
  if (score >= 60) return 'Recent';
  return 'Archive';
}
