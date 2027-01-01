import { redactSecrets } from '@/observability/scrub';
import type { FeedbackInput } from '../../../functions/src/feedbackShared';

export async function sendFeedback(input: Omit<FeedbackInput, 'version'>): Promise<void> {
  const { callRouted } = await import('@/sync/routedCallable');
  await callRouted<FeedbackInput, unknown>(
    'submitFeedback',
    { ...input, message: redactSecrets(input.message), version: __APP_RELEASE__ },
    undefined
  );
}
