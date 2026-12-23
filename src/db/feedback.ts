import { classifyIntent, journeyStage, looksLikeInjection, sentimentLabel, sentimentScore, urgency } from '@/engine/text';
import type { FeedbackItem } from './types';
export function analyzeItem(text: string): Pick<FeedbackItem, 'score' | 'sentiment' | 'intent' | 'urgency' | 'stage' | 'flagged'> {
  const score = sentimentScore(text);
  return { score, sentiment: sentimentLabel(score), intent: classifyIntent(text, score), urgency: urgency(text, score), stage: journeyStage(text), flagged: looksLikeInjection(text) };
}
