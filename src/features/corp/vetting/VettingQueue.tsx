import { useMemo, useRef, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DataTable,
  DisabledMenuItem,
  EmptyState,
  MenuItem,
  MenuSeparator,
  Panel,
  RowActionsMenu,
  textActionClassName,
  type DataTableColumn,
} from '@/components/ui';
import { CharacterAvatar } from '@/components/ui/CharacterAvatar';
import { Pill } from '@/components/ui/Pill';
import type { VettingReviewSummary } from '@/engine/vetting';
import { formatAge } from '@/lib/age';
import { useFocusAfterCommit } from '@/lib/useFocusAfterCommit';
import { useTimeZone } from '@/lib/timeFormat';
import { formatDateOnly } from '@/lib/timestamp';
import { useIsPhone } from '@/lib/useIsPhone';
import { useNow } from '@/lib/useNow';
import type { LeftFor } from './leftCorp';
import { requestMailCooldown } from './vettingRequestMail';
import { reviewKindLabel } from './vettingText';
import { needsYours, reviewResult } from './vettingView';
import { TableScroll } from '@/components/ui/TableScroll';

export function VettingResultPill({ review }: { review: VettingReviewSummary }) {
  const { t } = useTranslation();
  const { result, tone } = reviewResult(review);
  return (
    <Pill tone={tone}>
      {result === 'flags'
        ? t('vetting.result.flags', { count: review.flags })
        : t(`vetting.result.${result}`)}
    </Pill>
  );
}

export function LeftCorpPill() {
  const { t } = useTranslation();
  return <Pill tone="warning">{t('vetting.withdraw.leftCorp')}</Pill>;
}

interface VettingQueueProps {
  tab: 'open' | 'decided';
  rows: readonly VettingReviewSummary[];
  onOpen: (review: VettingReviewSummary) => void;
  reviewerId?: number;
  onRequestMail?: (review: VettingReviewSummary) => void;
  onCopyRequestLink?: () => void;
  onWithdraw?: (review: VettingReviewSummary) => void;
  left?: ReadonlyMap<number, LeftFor>;
}

const NOBODY_LEFT: ReadonlyMap<number, LeftFor> = new Map();

const firstName = (name: string) => name.split(' ')[0] ?? name;

export function VettingQueue({
  tab,
  rows,
  onOpen,
  reviewerId,
  onRequestMail,
  onCopyRequestLink,
  onWithdraw,
  left = NOBODY_LEFT,
}: VettingQueueProps) {
  const { t } = useTranslation();
  const now = useNow();
  const phone = useIsPhone();
  const timeZone = useTimeZone();
  const rootRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusAfterCommit = useFocusAfterCommit();
  const withdraw = useMemo(() => {
    if (!onWithdraw) return undefined;
    return (row: VettingReviewSummary) => {
      const index = rows.findIndex((entry) => entry.id === row.id);
      const rowAt = (at: number) => () =>
        rootRef.current?.querySelectorAll<HTMLElement>('tbody tr[tabindex="0"]')[at];
      focusAfterCommit(rowAt(index), rowAt(index - 1), headingRef);
      onWithdraw(row);
    };
  }, [focusAfterCommit, onWithdraw, rows]);
  const columns = useMemo<DataTableColumn<VettingReviewSummary>[]>(() => {
    const canClear = (row: VettingReviewSummary) =>
      onWithdraw !== undefined && row.state === 'requested' && left.has(row.pilot.characterId);
    const press = (event: MouseEvent, row: VettingReviewSummary) => {
      event.stopPropagation();
      withdraw?.(row);
    };
    const withdrawLabel = (row: VettingReviewSummary) =>
      t('vetting.withdraw.rowLabel', { name: row.pilot.name });
    const list: DataTableColumn<VettingReviewSummary>[] = [
      {
        id: 'pilot',
        header: t('vetting.queue.columns.pilot'),
        primary: true,
        render: (row) => (
          <span className="flex min-w-0 items-center gap-2">
            <CharacterAvatar characterId={row.pilot.characterId} size="sm" loading="lazy" />
            <span className="min-w-0">
              <span className="block truncate font-semibold text-accent">{row.pilot.name}</span>
              <span className="block truncate text-xs text-text-dim">
                {left.get(row.pilot.characterId)?.corporationName ?? row.pilot.corporationName}
              </span>
            </span>
          </span>
        ),
      },
      {
        id: 'kind',
        header: t('vetting.queue.columns.for'),
        render: (row) =>
          row.invite === undefined ? (
            reviewKindLabel(row, t)
          ) : (
            <span className={phone ? undefined : 'block'}>
              {reviewKindLabel(row, t)}
              <span className={phone ? 'text-text-dim' : 'block text-xs text-text-dim'}>
                {phone && ' · '}
                {t('vetting.queue.invite', { label: row.invite })}
              </span>
            </span>
          ),
      },
      {
        id: 'characters',
        header: t('vetting.queue.columns.characters'),
        align: 'right',
        className: 'tabular-nums max-xl:md:hidden',
        headerClassName: 'max-xl:md:hidden',
        phoneHidden: true,
        render: (row) =>
          phone ? (
            <span data-dense-omit />
          ) : row.characters > 0 ? (
            row.characters
          ) : (
            <span className="text-text-faint">-</span>
          ),
      },
      {
        id: 'result',
        header: t('vetting.queue.columns.result'),
        cardCorner: true,
        render: (row) => {
          const gone = left.has(row.pilot.characterId);
          return (
            <span className={phone ? 'flex flex-col items-end gap-1' : 'flex items-center gap-1.5'}>
              {row.state !== 'requested' && <VettingResultPill review={row} />}
              {row.state === 'requested' && !gone && (
                <Pill>
                  {t('vetting.requestRow.waitingFor', { name: firstName(row.pilot.name) })}
                </Pill>
              )}
              {gone && <LeftCorpPill />}
            </span>
          );
        },
      },
    ];
    if (tab === 'open') {
      list.push(
        {
          id: 'signoffs',
          header: t('vetting.queue.columns.signOffs'),
          className: 'whitespace-nowrap tabular-nums',
          render: (row) => (
            <span className={phone ? undefined : 'block'}>
              {t(phone ? 'vetting.queue.signedPhone' : 'vetting.queue.signed', {
                signed: row.signed,
                needed: row.needed,
              })}
              {needsYours(row) && (
                <span className={phone ? 'text-text' : 'block text-xs text-text'}>
                  {phone && ' · '}
                  {t('vetting.queue.yoursNeeded')}
                </span>
              )}
            </span>
          ),
        },
        {
          id: 'read',
          header: t('vetting.queue.columns.read'),
          align: 'right',
          className: 'whitespace-nowrap text-text-dim tabular-nums',
          render: (row) => {
            if (row.readAt !== null) return formatAge(Math.max(0, now - row.readAt), t);
            const age = formatAge(Math.max(0, now - row.createdAt), t);
            if (row.state !== 'requested') return t('vetting.queue.asked', { age });
            return (
              <span className={phone ? undefined : 'block'}>
                {row.requestedBy
                  ? t('vetting.requestRow.askedBy', { age, name: row.requestedBy.name })
                  : t('vetting.requestRow.asked', { age })}
                {canClear(row) ? (
                  !phone && (
                    <button
                      type="button"
                      aria-label={withdrawLabel(row)}
                      className={textActionClassName('-my-1 ml-auto w-fit')}
                      onClick={(event) => press(event, row)}
                    >
                      {t('vetting.withdraw.action')}
                    </button>
                  )
                ) : (
                  <span
                    className={
                      row.requestMail
                        ? phone
                          ? undefined
                          : 'block text-xs'
                        : phone
                          ? 'text-warning'
                          : 'block text-xs text-warning'
                    }
                  >
                    {phone && ' · '}
                    {row.requestMail
                      ? t('vetting.requestRow.mailSent', {
                          age: formatAge(Math.max(0, now - row.requestMail.sentAt), t),
                        })
                      : t('vetting.requestRow.mailNone')}
                  </span>
                )}
              </span>
            );
          },
        }
      );
      if (phone && rows.some(canClear)) {
        list.push({
          id: 'withdraw',
          header: '',
          stackEdge: 'below',
          render: (row) =>
            canClear(row) ? (
              <Button
                className="mt-1 w-full"
                aria-label={withdrawLabel(row)}
                onClick={(event) => press(event, row)}
              >
                {t('vetting.withdraw.action')}
              </Button>
            ) : null,
        });
      }
    } else {
      list.push(
        {
          id: 'outcome',
          header: t('vetting.queue.columns.outcome'),
          render: (row) => t(`vetting.status.state.${row.state}`),
        },
        {
          id: 'decided',
          header: t('vetting.queue.columns.decided'),
          align: 'right',
          className: 'whitespace-nowrap text-text-dim tabular-nums',
          render: (row) =>
            row.decidedAt !== null ? formatDateOnly(new Date(row.decidedAt), timeZone) : '-',
        }
      );
    }
    return list;
  }, [t, tab, now, timeZone, phone, left, rows, onWithdraw, withdraw]);

  const rowMenu = (row: VettingReviewSummary, tr: React.ReactElement) => {
    if (
      row.state !== 'requested' ||
      !onRequestMail ||
      !onCopyRequestLink ||
      left.has(row.pilot.characterId)
    ) {
      return tr;
    }
    const asker = row.requestedBy?.characterId === reviewerId;
    if (!asker && !withdraw) return tr;
    const name = firstName(row.pilot.name);
    const wait = requestMailCooldown(row.requestMail, now);
    const waitReason = row.requestMail
      ? t('vetting.requestRow.resendWait', {
          age: formatAge(Math.max(0, now - row.requestMail.sentAt), t),
        })
      : '';
    return (
      <RowActionsMenu
        name={row.pilot.name}
        items={
          <>
            {!asker ? null : wait ? (
              <DisabledMenuItem reason={waitReason}>
                <span>
                  {t('vetting.requestRow.resend', { name })}
                  <span className="block text-xs text-text-dim">{waitReason}</span>
                </span>
              </DisabledMenuItem>
            ) : (
              <MenuItem onSelect={() => onRequestMail(row)}>
                {t(row.requestMail ? 'vetting.requestRow.resend' : 'vetting.requestRow.send', {
                  name,
                })}
              </MenuItem>
            )}
            <MenuItem onSelect={onCopyRequestLink}>{t('vetting.requestRow.copyLink')}</MenuItem>
            {withdraw && (
              <>
                <MenuSeparator />
                <MenuItem onSelect={() => withdraw(row)}>{t('vetting.withdraw.action')}</MenuItem>
              </>
            )}
          </>
        }
      >
        {tr}
      </RowActionsMenu>
    );
  };

  if (rows.length === 0) {
    return (
      <Panel title={t(`vetting.queue.title.${tab}`)} headingRef={headingRef}>
        <EmptyState
          title={t(`vetting.queue.empty.${tab}.title`)}
          hint={t(`vetting.queue.empty.${tab}.hint`)}
        />
      </Panel>
    );
  }
  return (
    <Panel padded={false} title={t(`vetting.queue.title.${tab}`)} headingRef={headingRef}>
      <div ref={rootRef}>
        <TableScroll>
          <DataTable
            label={t(`vetting.queue.label.${tab}`)}
            columns={columns}
            rows={rows}
            rowKey={(row) => row.id}
            onRowClick={onOpen}
            rowContextMenu={onRequestMail ? rowMenu : undefined}
            rowMoreActions={onRequestMail !== undefined}
            stackLayout={phone ? 'dense' : 'labelled'}
          />
        </TableScroll>
      </div>
    </Panel>
  );
}
