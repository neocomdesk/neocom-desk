import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { ErrorBoundary } from '@/app/ErrorBoundary';
import * as routeChunks from '@/app/routeChunks';
import { Toast } from '@/components/ui/Toast';
import { DISCORD_URL } from '@/lib/links';
import { useFeedback } from './store';

const LazyFeedbackDialog = lazy(() =>
  routeChunks.guarded(() => import('./FeedbackDialog')).then((m) => ({ default: m.FeedbackDialog }))
);

export function FeedbackHost() {
  const { t } = useTranslation();
  const request = useFeedback((state) => state.request);
  const sent = useFeedback((state) => state.sent);
  const dismissSent = useFeedback((state) => state.dismissSent);
  const close = useFeedback((state) => state.close);
  const unavailable = (
    <Toast
      tone="danger"
      message={t('feedback.unavailable')}
      action={{
        label: 'Discord',
        onAction: () => window.open(DISCORD_URL, '_blank', 'noopener'),
      }}
      onClose={close}
    />
  );
  return (
    <>
      {request && (
        <ErrorBoundary fallback={unavailable}>
          <Suspense fallback={null}>
            <LazyFeedbackDialog request={request} />
          </Suspense>
        </ErrorBoundary>
      )}
      {sent && <Toast tone="success" message={t('feedback.sent')} onClose={dismissSent} />}
    </>
  );
}
