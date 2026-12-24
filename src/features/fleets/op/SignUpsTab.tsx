import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DataTable,
  EmptyState,
  MenuItem,
  Panel,
  RowActionsMenu,
  type DataTableColumn,
} from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { attendanceRows } from '@/engine/fleets/opView';
import { managesOp, opState, signUpQueue, waitlistOf, type FleetViewer } from '@/engine/fleets/ops';
import { pilotEft } from '@/engine/fleets/pilotFit';
import type { FleetOp, FleetSignUp } from '@/engine/fleets/types';
import { formatAge, MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useIsPhone } from '@/lib/useIsPhone';
import { useIsXlUp } from '@/lib/useIsXlUp';
import { removeSignUp } from '../fleetStore';
import { FitMarks } from '../FitMarks';
import { ReadinessMark } from '../readiness/ReadinessMark';
import { ShoppingListDialog } from '../readiness/ShoppingListDialog';
import type { OwnReadiness } from '../readiness/useOwnReadiness';
import { PilotName, ShipName, SkillCheck } from './parts';
import { skillRank } from './skillRank';
import { usePilotDialogs } from './PilotDialogs';
import { InviteActions, InviteMark, InviteNotices } from './InviteControls';
import { useFleetInvites } from './useFleetInvites';
import { useHullNames, useStandings } from './useOpData';
import { usePhoneTable } from './usePhoneTable';
import { useFleetClock } from './useFleetClock';
import { useRosterFilter } from './useRosterFilter';
import { Waitlist } from './Waitlist';

export function SignUpsTab({
  op,
  mine,
  viewer,
  readiness,
}: {
  op: FleetOp;
  mine: ReadonlySet<number>;
  viewer: FleetViewer;
  readiness?: ReadonlyMap<number, OwnReadiness>;
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const xl = useIsXlUp();
  const now = useTicker(MINUTE_MS);
  const state = opState(op);
  const shipName = useHullNames(op);
  const standings = useStandings(op.signUps.map((s) => s.characterId));
  const { menuItems, dialogs } = usePilotDialogs(op);
  const invites = useFleetInvites(op, viewer, now);
  const clock = useFleetClock();
  const attendance = attendanceRows(op);
  const present = new Set(attendance.filter((row) => row.inFleet).map((row) => row.characterId));
  const leftAt = new Map(attendance.map((row) => [row.characterId, row.leftAt]));
  const started = state === 'live';
  const waiting = waitlistOf(op);
  const position = new Map(waiting.map((w, i) => [w.characterId, i + 1]));
  const { overIds } = signUpQueue(op);
  const queueMark = (id: number) => {
    const place = position.get(id);
    if (place !== undefined) {
      return <Pill tone="warning">{t('fleets.signups.waitlisted', { position: place })}</Pill>;
    }
    return overIds.has(id) && !present.has(id) ? (
      <Pill tone="warning">{t('fleets.signups.overLimit')}</Pill>
    ) : undefined;
  };
  const presence = (id: number) => {
    if (present.has(id)) return <span data-dense-omit="" />;
    const invited = invites.stateOf(id);
    if (invited) return <InviteMark state={invited} now={now} />;
    const left = leftAt.get(id);
    return (
      <Pill>
        {left ? t('fleets.signups.left', { time: clock.when(left) }) : t('fleets.signups.notYet')}
      </Pill>
    );
  };

  const ship = (s: FleetSignUp) => (
    <ShipName typeId={s.shipTypeId} name={shipName(s.shipTypeId)} eft={pilotEft(op, s)} />
  );
  const [shopping, setShopping] = useState<number | null>(null);
  const shoppingFor = op.signUps.find((s) => s.characterId === shopping && mine.has(shopping));
  const seesReadiness = (s: FleetSignUp) =>
    mine.has(s.characterId)
      ? pilotEft(op, s) !== null
      : managesOp(viewer) || s.readiness !== undefined;
  const ready = (s: FleetSignUp) =>
    seesReadiness(s) && (
      <ReadinessMark
        signUp={s}
        own={readiness?.get(s.characterId)}
        checking={mine.has(s.characterId) && !readiness?.has(s.characterId)}
      />
    );
  const inviteOrder = (s: FleetSignUp) => {
    if (present.has(s.characterId)) return 2;
    return s.answer === 'coming' ? 0 : 1;
  };
  const answerPill = (s: FleetSignUp) => (
    <Pill tone={s.answer === 'coming' ? 'success' : 'neutral'}>
      {t(`fleets.signups.answers.${s.answer}`)}
    </Pill>
  );
  const isNotReady = (s: FleetSignUp) => {
    const own = readiness?.get(s.characterId);
    return own ? own.state === 'notReady' : s.readiness?.ready === false;
  };
  const invitable = (s: FleetSignUp) => !present.has(s.characterId) && s.characterId !== op.bossId;
  const inviting = invites.available && op.signUps.some(invitable);
  const tight = inviting && !xl && !phone;
  const columns: DataTableColumn<FleetSignUp>[] = [
    {
      id: 'pilot',
      header: t('fleets.signups.pilot'),
      primary: true,
      sortValue: (s) => s.name,
      render: (s) => (
        <PilotName
          characterId={s.characterId}
          name={s.name}
          standing={standings?.get(s.characterId)}
          mark={queueMark(s.characterId)}
          detail={
            phone ? (
              <>
                <span className="basis-full">
                  {t(`fleets.op.role.${s.role}`)} · {ship(s)}
                </span>
                <FitMarks op={op} pilot={s} />
                <SkillCheck op={op} pilot={s} own={mine.has(s.characterId)} />
                {ready(s)}
              </>
            ) : tight && (s.answer !== 'coming' || isNotReady(s)) ? (
              <>
                {s.answer !== 'coming' && answerPill(s)}
                {isNotReady(s) && ready(s)}
              </>
            ) : undefined
          }
        />
      ),
    },
    {
      id: 'role',
      header: t('fleets.signups.role'),
      phoneHidden: true,
      sortValue: (s) => t(`fleets.op.role.${s.role}`),
      render: (s) => t(`fleets.op.role.${s.role}`),
    },
    {
      id: 'ship',
      header: t('fleets.signups.ship'),
      phoneHidden: true,
      sortValue: (s) => shipName(s.shipTypeId),
      render: (s) => (
        <span className="inline-flex items-center gap-1.5">
          {ship(s)}
          <FitMarks op={op} pilot={s} />
        </span>
      ),
    },
    ...(started && op.signUps.some((s) => !present.has(s.characterId))
      ? [
          {
            id: 'present',
            header: t('fleets.signups.inFleet'),
            cardCorner: true,
            sortValue: inviteOrder,
            render: (s: FleetSignUp) => presence(s.characterId),
          },
        ]
      : []),
    {
      id: 'fit',
      header: t('fleets.signups.fitCheck'),
      phoneHidden: true,
      sortValue: skillRank,
      render: (s) => <SkillCheck op={op} pilot={s} own={mine.has(s.characterId)} />,
    },
    ...(op.signUps.some(seesReadiness)
      ? [
          {
            id: 'ready',
            header: t('fleets.readiness.column'),
            phoneHidden: true,
            sortValue: (s: FleetSignUp) =>
              readiness?.get(s.characterId)?.state ?? String(s.readiness?.ready),
            render: ready,
          },
        ]
      : []),
    {
      id: 'answer',
      header: t('fleets.signups.answer'),
      phoneHidden: true,
      sortValue: (s) => s.answer,
      render: answerPill,
    },
    {
      id: 'when',
      header: t('fleets.signups.signedUpAt'),
      phoneHidden: true,
      sortValue: (s) => s.at,
      render: (s) => formatAge(now - s.at, t),
    },
    ...(inviting
      ? [
          {
            id: 'invite',
            header: t('fleets.waitlist.actions'),
            align: 'right' as const,
            stackEdge: 'below' as const,
            render: (s: FleetSignUp) =>
              invitable(s) ? (
                <span className="flex w-full items-center gap-2 whitespace-nowrap sm:justify-end">
                  <InviteActions invites={invites} pilot={s} />
                </span>
              ) : (
                <span data-dense-omit="" />
              ),
          },
        ]
      : []),
  ];

  const { shown, bar } = useRosterFilter(
    op.signUps,
    (s) => s.name,
    (s) => s.role
  );
  const roomy = !inviting && (xl || !op.signUps.some(seesReadiness));
  const leftOut = [...(roomy ? [] : ['when']), ...(tight ? ['ready', 'answer'] : [])];
  const fitted = columns.filter((column) => !leftOut.includes(column.id));
  const { table, picker } = usePhoneTable(phone ? columns : fitted, shown, {
    columnId: inviting ? 'present' : 'when',
    direction: 'asc',
  });
  const total = op.signUps.length;
  const meta = started
    ? t('fleets.signups.meta.inFleet', {
        count: total,
        present: op.signUps.filter((s) => present.has(s.characterId)).length,
      })
    : t('fleets.signups.meta.planned', { count: total });
  const waitlist = waiting.length > 0 && (
    <Waitlist op={op} waiting={waiting} mine={mine} viewer={viewer} invites={invites} />
  );

  return (
    <div className="space-y-4">
      {started && waitlist}
      <Panel title={t('fleets.signups.title')} meta={meta} actions={picker} padded={false}>
        {bar(null)}
        {total === 0 ? (
          <EmptyState
            title={t('fleets.signups.empty')}
            hint={op.takesSignUps ? undefined : t('fleets.signups.off')}
          />
        ) : (
          <DataTable
            {...table}
            label={t('fleets.signups.title')}
            className="[&_th]:whitespace-nowrap"
            stackLayout="dense"
            groupBy={{
              key: (s) => s.answer,
              minSize: 1,
              defaultExpanded: () => true,
              renderHeader: (rows) => (
                <span className="text-xs font-semibold uppercase">
                  {t(`fleets.signups.answers.${rows[0]!.answer}`)} · {rows.length}
                </span>
              ),
            }}
            rowKey={(s) => s.characterId}
            rowMoreActions
            rowContextMenu={(s, tr) => (
              <RowActionsMenu
                name={s.name}
                modal={false}
                linksKeepBrowserMenu
                items={menuItems(s, {
                  checks: managesOp(viewer),
                  role: viewer.creator || mine.has(s.characterId) ? s.role : null,
                  extra: (viewer.creator || mine.has(s.characterId)) && (
                    <>
                      {mine.has(s.characterId) &&
                        ['notReady', 'unknown'].includes(
                          readiness?.get(s.characterId)?.state ?? ''
                        ) && (
                          <MenuItem onSelect={() => setShopping(s.characterId)}>
                            {t('fleets.readiness.menu')}
                          </MenuItem>
                        )}
                      <MenuItem
                        className="text-danger"
                        onSelect={() => void removeSignUp(op.id, s.characterId)}
                      >
                        {t('fleets.signups.menu.remove')}
                      </MenuItem>
                    </>
                  ),
                })}
              >
                {tr}
              </RowActionsMenu>
            )}
          />
        )}
      </Panel>
      {!started && waitlist}
      {dialogs}
      <InviteNotices invites={invites} />
      {shoppingFor && pilotEft(op, shoppingFor) !== null && (
        <ShoppingListDialog op={op} signUp={shoppingFor} onClose={() => setShopping(null)} />
      )}
    </div>
  );
}
