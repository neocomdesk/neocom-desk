import { useCallback, useMemo, useRef, type MouseEvent, type ReactNode } from 'react';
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
import { cx } from '@/lib/cx';
import { useFocusAfterCommit } from '@/lib/useFocusAfterCommit';
import { useTimeZone } from '@/lib/timeFormat';
import { formatDateOnly } from '@/lib/timestamp';
import { useIsPhone } from '@/lib/useIsPhone';
import { useNow } from '@/lib/useNow';
import type { LeftCorp } from './leftCorp';
import { LeftCorpPill } from './LeftCorpPill';
import { requestMailCooldown } from './vettingRequestMail';
import { firstName, reviewKindLabel } from './vettingText';
import { isLive, needsYours, reviewResult } from './vettingView';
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

interface VettingQueueProps {
  tab: 'open' | 'decided';
  rows: readonly VettingReviewSummary[];
  onOpen: (review: VettingReviewSummary) => void;
  reviewerId: number;
  onRequestMail: (review: VettingReviewSummary) => void;
  onCopyRequestLink: () => void;
  onWithdraw: (review: VettingReviewSummary) => void;
  left: LeftCorp;
}

const saysOutcome = (row: VettingReviewSummary) =>
  row.state === 'withdrawn' || row.state === 'declined';

function RequestAge({
  review,
  now,
  phone,
  children,
}: {
  review: VettingReviewSummary;
  now: number;
  phone: boolean;
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const age = (at: number) => formatAge(Math.max(0, now - at), t);
  return (
    <span className={phone ? undefined : 'block'}>
      {review.requestedBy
        ? t('vetting.requestRow.askedBy', {
            age: age(review.createdAt),
            name: review.requestedBy.name,
          })
        : t('vetting.requestRow.asked', { age: age(review.createdAt) })}
      {children}
    </span>
  );
}

function RequestMailState({
  review,
  now,
  phone,
}: {
  review: VettingReviewSummary;
  now: number;
  phone: boolean;
}) {
  const { t } = useTranslation();
  return (
    <span className={cx(!phone && 'block text-xs', !review.requestMail && 'text-warning')}>
      {phone && ' · '}
      {review.requestMail
        ? t('vetting.requestRow.mailSent', {
            age: formatAge(Math.max(0, now - review.requestMail.sentAt), t),
          })
        : t('vetting.requestRow.mailNone')}
    </span>
  );
}

function WithdrawAction({
  name,
  phone,
  onWithdraw,
}: {
  name: string;
  phone: boolean;
  onWithdraw: () => void;
}) {
  const { t } = useTranslation();
  const shared = {
    'aria-label': t('vetting.withdraw.rowLabel', { name }),
    onClick: (event: MouseEvent) => {
      event.stopPropagation();
      onWithdraw();
    },
    children: t('vetting.withdraw.action'),
  };
  return phone ? (
    <Button className="mt-1 w-full" {...shared} />
  ) : (
    <button type="button" className={textActionClassName('-my-1 ml-auto w-fit')} {...shared} />
  );
}

export function VettingQueue({
  tab,
  rows,
  onOpen,
  reviewerId,
  onRequestMail,
  onCopyRequestLink,
  onWithdraw,
  left,
}: VettingQueueProps) {
  const { t } = useTranslation();
  const now = useNow();
  const phone = useIsPhone();
  const timeZone = useTimeZone();
  const rootRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusAfterCommit = useFocusAfterCommit();
  const withdraw = useCallback(
    (row: VettingReviewSummary) => {
      const index = rows.findIndex((entry) => entry.id === row.id);
      const rowAt = (at: number) => () =>
        rootRef.current?.querySelectorAll<HTMLElement>('tbody tr[tabindex="0"]')[at];
      focusAfterCommit(rowAt(index), rowAt(index - 1), headingRef);
      onWithdraw(row);
    },
    [focusAfterCommit, onWithdraw, rows]
  );
  const columns = useMemo<DataTableColumn<VettingReviewSummary>[]>(() => {
    const canClear = (row: VettingReviewSummary) => row.state === 'requested' && left.has(row.id);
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
                {left.get(row.id)?.corporationName ?? row.pilot.corporationName}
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
          if (!phone && saysOutcome(row)) return <span className="text-text-faint">-</span>;
          const gone = isLive(row.state) && left.has(row.id);
          return (
            <span className={phone ? 'flex flex-col items-end gap-1' : 'flex items-center gap-1.5'}>
              {row.state !== 'requested' && <VettingResultPill review={row} />}
              {row.state === 'requested' && !gone && (
                <Pill>
                  {phone
                    ? t('vetting.requestRow.waiting')
                    : t('vetting.requestRow.waitingFor', { name: firstName(row.pilot.name) })}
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
            if (row.state !== 'requested') {
              return t('vetting.queue.asked', {
                age: formatAge(Math.max(0, now - row.createdAt), t),
              });
            }
            const direct = canClear(row);
            return (
              <RequestAge review={row} now={now} phone={phone}>
                {!direct && <RequestMailState review={row} now={now} phone={phone} />}
                {direct && !phone && (
                  <WithdrawAction
                    name={row.pilot.name}
                    phone={false}
                    onWithdraw={() => withdraw(row)}
                  />
                )}
              </RequestAge>
            );
          },
        }
      );
      if (phone) {
        list.push({
          id: 'withdraw',
          header: '',
          stackEdge: 'below',
          render: (row) =>
            canClear(row) ? (
              <WithdrawAction name={row.pilot.name} phone onWithdraw={() => withdraw(row)} />
            ) : null,
        });
      }
    } else {
      list.push(
        {
          id: 'outcome',
          header: t('vetting.queue.columns.outcome'),
          render: (row) =>
            phone && saysOutcome(row) ? (
              <span data-dense-omit />
            ) : (
              t(`vetting.status.state.${row.state}`)
            ),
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
  }, [t, tab, now, timeZone, phone, left, withdraw]);

  const rowMenu = (row: VettingReviewSummary, tr: React.ReactElement) => {
    if (row.state !== 'requested' || left.has(row.id)) return tr;
    const asker = row.requestedBy?.characterId === reviewerId;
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
            <MenuSeparator />
            <MenuItem onSelect={() => withdraw(row)}>{t('vetting.withdraw.action')}</MenuItem>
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
            rowContextMenu={rowMenu}
            rowMoreActions
            stackLayout={phone ? 'dense' : 'labelled'}
          />
        </TableScroll>
      </div>
    </Panel>
  );
}
