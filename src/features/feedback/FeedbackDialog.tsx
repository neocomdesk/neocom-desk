import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { pageLabelFor } from '@/app/documentTitle';
import {
  Button,
  Field,
  Fields,
  IconButton,
  Modal,
  SegmentedControl,
  TextArea,
  TextInput,
} from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { InlineError } from '@/components/ui/InlineError';
import { ExternalLink } from '@/components/ui/ExternalLink';
import * as Icon from '@/components/ui/icons';
import { callableErrorCode } from '@/lib/callableError';
import { writeToClipboard } from '@/lib/clipboard';
import { DISCORD_URL } from '@/lib/links';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import {
  FEEDBACK_CONTACT_MAX,
  FEEDBACK_KINDS,
  FEEDBACK_MESSAGE_MAX,
  type FeedbackKind,
} from '../../../functions/src/feedbackShared';
import { sendFeedback } from './sendFeedback';
import { useFeedback, type FeedbackRequest } from './store';

type Failure = 'failed' | 'limited';

export function FeedbackDialog({ request }: { request: FeedbackRequest }) {
  const { t } = useTranslation();
  const close = useFeedback((state) => state.close);
  const [kind, setKind] = useState<FeedbackKind>('bug');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [page, setPage] = useState(request.page);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const { copied, flash } = useCopyFeedback<'copied' | 'copyFailed'>(2000);
  const pageLabel = page ? pageLabelFor(page, t) : null;
  const ready = message.trim() !== '' && !sending;

  const send = async () => {
    if (!ready) return;
    setSending(true);
    setFailure(null);
    try {
      await sendFeedback({
        kind,
        message: message.trim(),
        ...(contact.trim() && { contact: contact.trim() }),
        ...(page && { page }),
      });
      useFeedback.getState().delivered(request);
    } catch (error) {
      setFailure(callableErrorCode(error) === 'resource-exhausted' ? 'limited' : 'failed');
      setSending(false);
    }
  };

  return (
    <Modal
      open
      onClose={close}
      title={t('feedback.title')}
      dirty={message !== ''}
      footer={
        <DialogFooter className="flex-wrap">
          <Button onClick={close}>{t('feedback.cancel')}</Button>
          {failure && (
            <Button
              onClick={() =>
                void writeToClipboard(message).then(
                  () => flash('copied'),
                  () => flash('copyFailed')
                )
              }
            >
              {t(`feedback.${copied ?? 'copy'}`)}
            </Button>
          )}
          <Button
            variant="primary"
            loading={sending}
            disabled={message.trim() === ''}
            onClick={() => void send()}
          >
            {t(failure ? 'feedback.tryAgain' : 'feedback.send')}
          </Button>
        </DialogFooter>
      }
    >
      <div className="space-y-3">
        <SegmentedControl
          label={t('feedback.kindLabel')}
          fill
          value={kind}
          onChange={setKind}
          options={FEEDBACK_KINDS.map((value) => ({ value, label: t(`feedback.kind.${value}`) }))}
        />
        <Fields variant="stacked">
          <Field label={t(`feedback.prompt.${kind}`)} htmlFor="feedback-message">
            <TextArea
              id="feedback-message"
              rows={6}
              maxLength={FEEDBACK_MESSAGE_MAX}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              onSubmitChord={() => void send()}
            />
          </Field>
          <Field label={t('feedback.contact')} htmlFor="feedback-contact">
            <TextInput
              id="feedback-contact"
              maxLength={FEEDBACK_CONTACT_MAX}
              value={contact}
              onChange={(event) => setContact(event.target.value)}
            />
          </Field>
        </Fields>
        {pageLabel && (
          <div className="flex items-center gap-1 text-xs">
            <span className="text-text-dim">{t('feedback.page')}</span>
            <span className="min-w-0 truncate">{pageLabel}</span>
            <IconButton
              size="sm"
              label={t('feedback.removePage')}
              icon={<Icon.Close />}
              onClick={() => setPage(null)}
            />
          </div>
        )}
        <p className="text-xs text-text-dim">{t('feedback.disclosure')}</p>
        {failure && (
          <div className="space-y-1 text-xs">
            <InlineError>{t(`feedback.${failure}`)}</InlineError>
            <p>
              <ExternalLink href={DISCORD_URL}>{t('feedback.discordInstead')}</ExternalLink>
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}
