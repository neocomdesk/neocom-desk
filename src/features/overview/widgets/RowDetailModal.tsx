import { Fragment, useState } from 'react';
import { OreIcon } from '@/features/miningTax/OreIcon';
import { cx } from '@/lib/cx';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Eyebrow,
  Modal,
  ProgressBar,
  SplitButtonChevron,
  STAT_CHIP_TONE_TEXT_CLASS,
} from '@/components/ui';
import { Well } from '@/components/ui/Well';
import { Pill } from '@/components/ui/Pill';
import { buttonClassName } from '@/components/ui/buttonClassName';
import { writeToClipboardLater } from '@/lib/clipboard';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { SetDestinationButton } from '@/features/market/SetDestinationButton';
import { JumpsLink } from '@/features/route/JumpsLink';
import type { RowDetailModel } from './data/types';

function Place({ place }: { place: NonNullable<RowDetailModel['place']> }) {
  const { t } = useTranslation();
  return (
    <SetDestinationButton
      locationId={place.structureId ?? place.systemId}
      placeName={place.name}
      routeLink={
        place.jumps === undefined ? undefined : (
          <JumpsLink
            systemId={place.systemId}
            label={t('overview.widgets.rowDetail.routeLabel', { place: place.name })}
          >
            {t('overview.widgets.rowDetail.jumps', { count: place.jumps })}
          </JumpsLink>
        )
      }
    />
  );
}

function Status({ status }: { status: NonNullable<RowDetailModel['status']> }) {
  return (
    <Well size="lg" className="space-y-1.5">
      {status.badge && <Pill tone={status.tone}>{status.badge}</Pill>}
      {status.text && <p className="text-xl font-semibold tabular-nums">{status.text}</p>}
      {status.note && <p className="text-xs text-text-dim">{status.note}</p>}
    </Well>
  );
}

function Facts({ facts, as }: Pick<RowDetailModel, 'facts'> & { as?: 'rows' }) {
  if (as === 'rows')
    return (
      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-6 gap-y-2">
        {facts.map((fact) => (
          <Fragment key={fact.label}>
            <dt>
              <Eyebrow>{fact.label}</Eyebrow>
            </dt>
            <dd className="min-w-0 break-words text-sm tabular-nums">{fact.value}</dd>
          </Fragment>
        ))}
      </dl>
    );
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
      {facts.map((fact) => (
        <div key={fact.label} className="min-w-0">
          <dt>
            <Eyebrow>{fact.label}</Eyebrow>
          </dt>
          <dd className="mt-0.5 break-words text-sm">{fact.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Meters({ meters }: { meters: NonNullable<RowDetailModel['meters']> }) {
  return (
    <section className="space-y-3">
      <Eyebrow>{meters.title}</Eyebrow>
      {meters.items.map((item) => (
        <div key={item.label}>
          <div className="mb-1 flex items-center justify-between gap-2 text-sm">
            <span>
              {item.label} <Pill>{item.badge}</Pill>
            </span>
            <span className="tabular-nums text-text-dim">{item.readout}</span>
          </div>
          <ProgressBar value={item.value} max={item.max} label={item.label} />
          {item.note && <p className="mt-1 text-xs text-text-dim">{item.note}</p>}
        </div>
      ))}
    </section>
  );
}

function List({ list }: { list: NonNullable<RowDetailModel['list']> }) {
  return (
    <section className="space-y-2">
      <Eyebrow>{list.title}</Eyebrow>
      <ul className="divide-y divide-line text-sm">
        {list.items.map((item) => (
          <li key={item.key} className="flex items-center justify-between gap-3 py-1.5">
            <span className={cx('flex min-w-0 items-center gap-2', item.share && 'w-2/5 shrink-0')}>
              {item.badge !== undefined && <Pill tone={item.tone}>{item.badge}</Pill>}
              {item.typeId !== undefined && (
                <OreIcon typeId={item.typeId} size={32} className="size-6 shrink-0" />
              )}
              <span className="truncate">{item.text}</span>
            </span>
            {item.share && (
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <span className="min-w-0 flex-1">
                  <ProgressBar value={item.share.value} max={100} label={item.text} />
                </span>
                <span className="w-10 shrink-0 text-right tabular-nums">{item.share.label}</span>
              </span>
            )}
            {item.value !== '' && (
              <span
                className={cx(
                  'shrink-0 text-right tabular-nums text-text-dim',
                  item.share && 'w-24 text-xs'
                )}
              >
                {item.value}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Footnotes({ footnotes }: { footnotes: NonNullable<RowDetailModel['footnotes']> }) {
  return (
    <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-dim">
      {footnotes.map((note) => (
        <span key={note.text} className={cx(note.tone && STAT_CHIP_TONE_TEXT_CLASS[note.tone])}>
          {note.text}
        </span>
      ))}
    </p>
  );
}

function CopyButton({ copy }: { copy: NonNullable<RowDetailModel['copy']> }) {
  const { t } = useTranslation();
  const { copied, flash } = useCopyFeedback<'copied' | 'failed'>(2000);
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      loading={busy}
      onClick={() => {
        setBusy(true);
        void writeToClipboardLater(copy.text())
          .then(
            () => flash('copied'),
            () => flash('failed')
          )
          .finally(() => setBusy(false));
      }}
    >
      {copied === null
        ? copy.label
        : t(copied === 'copied' ? 'survey.start.copied' : 'survey.start.copyFailed')}
    </Button>
  );
}

export function RowDetailModal({
  detail,
  onClose,
}: {
  detail: RowDetailModel | null;
  onClose: () => void;
}) {
  const hasActions = detail !== null && (detail.place !== undefined || detail.link !== undefined);
  return (
    <Modal
      open={detail !== null}
      onClose={onClose}
      title={detail?.title ?? ''}
      placement="detail"
      footer={
        hasActions && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            {detail.place && <Place place={detail.place} />}
            {detail.link && (
              <div className="ml-auto flex flex-wrap justify-end gap-2 whitespace-nowrap">
                {detail.copy && <CopyButton key={detail.title} copy={detail.copy} />}
                <div className="flex">
                  <Link
                    to={detail.link.to}
                    className={buttonClassName({
                      variant: 'primary',
                      size: 'sm',
                      className: detail.link.more ? 'rounded-r-none' : undefined,
                    })}
                  >
                    {detail.link.label}
                  </Link>
                  {detail.link.more && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <SplitButtonChevron size="sm" label={detail.link.more.menuLabel} />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="min-w-44">
                        <DropdownMenuItem asChild>
                          <Link to={detail.link.more.to}>{detail.link.more.label}</Link>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </div>
            )}
          </div>
        )
      }
    >
      {detail && (
        <div className="space-y-5">
          {detail.subtitle && <p className="-mb-2 text-sm text-text-dim">{detail.subtitle}</p>}
          {detail.status && <Status status={detail.status} />}
          {detail.notes && <p className="text-sm whitespace-pre-line">{detail.notes}</p>}
          <Facts facts={detail.facts} as={detail.factsAs} />
          {detail.meters && <Meters meters={detail.meters} />}
          {detail.list && <List list={detail.list} />}
          {detail.footnotes && <Footnotes footnotes={detail.footnotes} />}
        </div>
      )}
    </Modal>
  );
}
