import { useCallback, useState, type ReactNode } from 'react';
import { Toast, type ToastTone } from '@/components/ui/Toast';
import { NOTICE_MS } from '@/components/ui/useTimedToast';

interface NoticeOptions {
  tone?: ToastTone;
  durationMs?: number;
}

export type NotifyFitting = (message: string, options?: NoticeOptions) => void;

export function useFittingNotice(): { notify: NotifyFitting; toast: ReactNode } {
  const [notice, setNotice] = useState<(NoticeOptions & { message: string }) | null>(null);
  const notify = useCallback<NotifyFitting>(
    (message, options) => setNotice({ message, ...options }),
    []
  );
  const toast = notice && (
    <Toast
      message={notice.message}
      instance={notice}
      tone={notice.tone}
      durationMs={notice.durationMs ?? NOTICE_MS}
      onClose={() => setNotice(null)}
    />
  );
  return { notify, toast };
}
