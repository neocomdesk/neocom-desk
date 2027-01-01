import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import * as routeChunks from '@/app/routeChunks';
import { Toast } from '@/components/ui/Toast';
import { useFeedback } from './store';

const LazyFeedbackDialog = lazy(() =>
  routeChunks.guarded(() => import('./FeedbackDialog')).then((m) => ({ default: m.FeedbackDialog }))
);

export function FeedbackHost() {
  const { t } = useTranslation();
  const request = useFeedback((state) => state.request);
  const sent = useFeedback((state) => state.sent);
  const dismissSent = useFeedback((state) => state.dismissSent);
  return (
    <>
      {request && (
        <Suspense fallback={null}>
          <LazyFeedbackDialog request={request} />
        </Suspense>
      )}
      {sent && <Toast tone="success" message={t('feedback.sent')} onClose={dismissSent} />}
    </>
  );
}
