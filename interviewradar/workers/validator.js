import { supabase }      from '../backend/src/db/supabase.js';
import { validateQuestion } from '../backend/src/services/ai.js';
import { logger }           from '../backend/src/lib/logger.js';

/**
 * Re-validates a flagged question via AI.
 * Called when flag_count reaches the threshold (3).
 * Deactivates the question if AI also finds it invalid.
 */
export async function revalidateQuestion({ questionId }) {
  logger.info({ event: 'revalidate_start', questionId });

  const { data: q, error } = await supabase
    .from('questions')
    .select('id, text, flag_count')
    .eq('id', questionId)
    .single();

  if (error || !q) {
    logger.warn({ event: 'revalidate_not_found', questionId });
    return;
  }

  const result = await validateQuestion(q.text).catch(() => ({ valid: true }));

  if (!result.valid) {
    await supabase
      .from('questions')
      .update({ is_active: false, deactivated_reason: 'ai_revalidation' })
      .eq('id', questionId);
    logger.info({ event: 'question_deactivated', questionId, reason: 'ai_revalidation' });
  } else {
    // Question is fine — reset flag count to prevent spam flagging
    await supabase
      .from('questions')
      .update({ flag_count: 0, validated_at: new Date().toISOString() })
      .eq('id', questionId);
    logger.info({ event: 'question_revalidated_ok', questionId });
  }
}
