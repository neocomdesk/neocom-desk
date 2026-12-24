import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton, NativeSelect } from '@/components/ui';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import * as Icon from '@/components/ui/icons';
import {
  busiestHour,
  DAY_HOURS,
  hourShift,
  hoursInRange,
  rotateWeek,
  shareInHours,
  wrapHour,
  type PlayHours,
} from '@/engine/activityHours';
import { sum } from '@/engine/math';
import { HOUR_MS } from '@/lib/age';
import { weekdayLabels } from '@/lib/calendarGrid';
import { cx } from '@/lib/cx';
import { useTimeFormat, timeZoneFor } from '@/lib/timeFormat';
import { formatTimeOfDay } from '@/lib/timestamp';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useNow } from '@/lib/useNow';
import { InfoFold } from './InfoFold';
import { InfoSection } from './InfoSection';
import { usePlayHours } from './playHours';

function clock(hour: number, minute: number, timeZone: 'UTC' | undefined): string {
  return timeZone === 'UTC'
    ? formatTimeOfDay(new Date(Date.UTC(2000, 0, 1, hour, minute)), 'UTC')
    : formatTimeOfDay(new Date(2000, 0, 1, hour, minute));
}

const HOURS = Array.from({ length: DAY_HOURS }, (_, hour) => hour);

function PlayHoursEditor({
  value,
  binOf,
  label,
  onClear,
}: {
  value: PlayHours | null;
  binOf: (localHour: number) => number;
  label: (bin: number) => string;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const [start, setStart] = useState<number | null>(value?.start ?? null);
  const [end, setEnd] = useState<number | null>(value?.end ?? null);
  const invalid = start !== null && start === end;
  function pick(nextStart: number | null, nextEnd: number | null) {
    setStart(nextStart);
    setEnd(nextEnd);
    if (nextStart !== null && nextEnd !== null && nextStart !== nextEnd)
      void usePlayHours.getState().setValue({ start: nextStart, end: nextEnd });
  }
  const options = HOURS.toSorted((a, b) => binOf(a) - binOf(b)).map((hour) => (
    <option key={hour} value={hour}>
      {label(binOf(hour))}
    </option>
  ));
  const placeholder = (
    <option value="" disabled>
      {t('placeInfo.system.playHoursPick')}
    </option>
  );
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-text">
      <label className="flex items-center gap-2">
        {t('placeInfo.system.playHoursFrom')}
        <NativeSelect
          size="sm"
          value={start ?? ''}
          onChange={(e) => pick(Number(e.target.value), end)}
        >
          {start === null && placeholder}
          {options}
        </NativeSelect>
      </label>
      <label className="flex items-center gap-2">
        {t('placeInfo.system.playHoursTo')}
        <NativeSelect
          size="sm"
          value={end ?? ''}
          onChange={(e) => pick(start, Number(e.target.value))}
        >
          {end === null && placeholder}
          {options}
        </NativeSelect>
      </label>
      {value && (
        <Button size="sm" onClick={onClear}>
          {t('placeInfo.system.playHoursClear')}
        </Button>
      )}
      {invalid && (
        <p role="alert" className="w-full text-danger">
          {t('placeInfo.system.playHoursInvalid')}
        </p>
      )}
    </div>
  );
}

const WEEK_GRID = 'grid grid-cols-[auto_repeat(24,minmax(0,1fr))] gap-0.5';
const AXIS_HOURS = [0, 6, 12, 18];
const LEGEND_SHARES = [0.1, 0.4, 0.7, 1];
const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];

function useHourClock() {
  const { t } = useTranslation();
  const now = useNow();
  const format = useTimeFormat((state) => state.value);
  const timeZone = timeZoneFor(format);
  const localOffset = -new Date(now).getTimezoneOffset();
  const offset = format === 'eve' ? 0 : localOffset;
  const startMinute = offset - hourShift(offset) * 60;
  return {
    now,
    localOffset,
    offset,
    clockName: t(format === 'eve' ? 'placeInfo.system.clockEve' : 'placeInfo.system.clockLocal'),
    label: (hour: number) => clock(hour, startMinute, timeZone),
  };
}

const totalsByHour = (week: readonly (readonly number[])[]): number[] =>
  HOURS.map((hour) => sum(week.map((day) => day[hour]!)));

function HourAxis({ label }: { label: (hour: number) => string }) {
  return (
    <>
      <span />
      {AXIS_HOURS.map((hour) => (
        <span key={hour} className="col-span-6 whitespace-nowrap leading-none">
          {label(hour)}
        </span>
      ))}
    </>
  );
}

function heat(share: number): string {
  if (share === 0) return 'var(--color-panel-2)';
  return `color-mix(in oklab, var(--color-danger) ${Math.round(12 + share * 88)}%, var(--color-panel-2))`;
}

const TEXT = {
  system: {
    title: 'placeInfo.system.pattern',
    caption: 'placeInfo.system.hourOfDayTitle',
    label: 'placeInfo.system.hourOfDayLabel',
    share: 'placeInfo.system.playHoursShare',
  },
  pilot: {
    title: 'travel.pilot.hours.title',
    caption: 'travel.pilot.hours.caption',
    label: 'travel.pilot.hours.label',
    share: 'travel.pilot.hours.share',
  },
  group: {
    caption: 'killReport.hoursCaption',
    label: 'travel.pilot.hours.label',
    share: 'travel.pilot.hours.share',
  },
} as const;

type WeekHours = readonly (readonly number[])[];

function useBusiestText(weekHours: WeekHours): string | null {
  const { t } = useTranslation();
  const { offset, label } = useHourClock();
  const busiest = busiestHour(rotateWeek(weekHours, offset));
  return (
    busiest &&
    t('placeInfo.system.busiest', {
      day: weekdayLabels()[MONDAY_FIRST.indexOf(busiest.day)],
      time: label(busiest.hour),
    })
  );
}

export function KillWeek({
  weekHours,
  subject = 'system',
}: {
  weekHours: WeekHours;
  subject?: 'system' | 'pilot';
}) {
  const { t } = useTranslation();
  return (
    <InfoSection title={t(TEXT[subject].title)} meta={useBusiestText(weekHours)}>
      <WeekGrid weekHours={weekHours} subject={subject} />
    </InfoSection>
  );
}

function WeekGrid({ weekHours, subject }: { weekHours: WeekHours; subject: keyof typeof TEXT }) {
  const text = TEXT[subject];
  const { t } = useTranslation();
  const { now, localOffset, offset, clockName, label } = useHourClock();
  const busiestText = useBusiestText(weekHours);
  useHydratedStore(usePlayHours);
  const playHours = usePlayHours((state) => state.value);
  const [editing, setEditing] = useState(false);

  const week = rotateWeek(weekHours, offset);
  const hourTotals = totalsByHour(week);
  const total = sum(hourTotals);
  const busiest = busiestHour(week);
  const here = new Date(now + hourShift(offset) * HOUR_MS);
  const mondayFirstNames = weekdayLabels();
  const dayName = (day: number) => mondayFirstNames[MONDAY_FIRST.indexOf(day)];
  const binOf = (localHour: number) =>
    wrapHour(localHour - hourShift(localOffset) + hourShift(offset));
  const marked = playHours
    ? hoursInRange({ start: binOf(playHours.start), end: binOf(playHours.end) })
    : null;
  const share = marked && total > 0 ? shareInHours(hourTotals, marked).share : null;
  const range = playHours
    ? t('placeInfo.system.playHoursRange', {
        start: label(binOf(playHours.start)),
        end: label(binOf(playHours.end)),
      })
    : '';
  const chartLabel = t(text.label, { count: total, clock: clockName });
  const described =
    share === null
      ? chartLabel
      : t('placeInfo.system.hourOfDayLabelShare', { label: chartLabel, share, range });

  return (
    <>
      <p className="mb-1.5 text-[0.6875rem] text-text-dim">
        {t(text.caption, { clock: clockName })}
      </p>
      <div
        role="img"
        aria-label={[described, busiestText].filter(Boolean).join(' ')}
        className={cx(WEEK_GRID, 'text-[0.6875rem] text-text-dim')}
      >
        {MONDAY_FIRST.map((day) => (
          <Fragment key={day}>
            <span className="flex items-center pr-1 leading-none">{dayName(day)}</span>
            {HOURS.map((hour) => (
              <i
                key={hour}
                className={cx(
                  'block h-4 rounded-[0.125rem] md:h-5',
                  day === here.getUTCDay() && hour === here.getUTCHours() && 'ring-2 ring-accent'
                )}
                style={{ backgroundColor: heat(busiest ? week[day]![hour]! / busiest.count : 0) }}
              />
            ))}
          </Fragment>
        ))}
        <span />
        {HOURS.map((hour) => (
          <i key={hour} className={cx('block h-0.5', marked?.has(hour) && 'bg-accent')} />
        ))}
        <HourAxis label={label} />
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-text-dim">
        {total === 0 && <p className="w-full">{t('placeInfo.system.noKills')}</p>}
        <p className="flex flex-wrap items-center gap-x-1.5">
          <span>{t('placeInfo.system.playHours')}</span>
          <span className={playHours ? 'text-text' : undefined}>
            {playHours ? range : t('placeInfo.system.playHoursNotSet')}
          </span>
          {share !== null && <span className="text-text">{t(text.share, { share })}</span>}
          <Popover open={editing} onOpenChange={setEditing}>
            <PopoverTrigger asChild>
              <IconButton
                icon={<Icon.Rename size={Icon.ICON_SIZE.sm} />}
                label={t('placeInfo.system.playHoursEdit')}
                size="sm"
                variant="plain"
              />
            </PopoverTrigger>
            <PopoverContent
              align="start"
              aria-label={t('placeInfo.system.playHoursEdit')}
              className="p-3"
            >
              <PlayHoursEditor
                value={playHours}
                binOf={binOf}
                label={label}
                onClear={() => {
                  void usePlayHours.getState().setValue(null);
                  setEditing(false);
                }}
              />
            </PopoverContent>
          </Popover>
        </p>
        <span className="flex items-center gap-1" aria-hidden="true">
          {t('placeInfo.system.fewerKills')}
          {LEGEND_SHARES.map((step) => (
            <i
              key={step}
              className="size-2.5 rounded-[0.125rem]"
              style={{ backgroundColor: heat(step) }}
            />
          ))}
          {t('placeInfo.system.moreKills')}
        </span>
      </div>
    </>
  );
}

function HoursCompared({ rows }: { rows: readonly { label: string; weekHours: WeekHours }[] }) {
  const { t } = useTranslation();
  const { offset, clockName, label } = useHourClock();
  const days = rows.map((row) => {
    const totals = totalsByHour(rotateWeek(row.weekHours, offset));
    return { label: row.label, totals, busiest: busiestHour([totals]) };
  });
  const caption = [
    t('killReport.hourCaption', { clock: clockName }),
    rows.length > 1 && t('killReport.versus.shaded'),
  ]
    .filter(Boolean)
    .join(' ');
  const described = days.flatMap(({ label: name, busiest }) =>
    busiest
      ? [
          t('killReport.versus.busiest', {
            name: name || t('travel.pilot.hours.title'),
            time: label(busiest.hour),
          }),
        ]
      : []
  );

  return (
    <div>
      <p className="mb-1.5 text-[0.6875rem] text-text-dim">{caption}</p>
      <div
        role="img"
        aria-label={[caption, ...described].join(' ')}
        className={cx(WEEK_GRID, 'text-[0.6875rem] text-text-dim')}
      >
        {days.map((day) => (
          <Fragment key={day.label}>
            <span className={cx('flex items-center leading-none', day.label && 'pr-1')}>
              {day.label}
            </span>
            {day.totals.map((count, hour) => (
              <i
                key={hour}
                className="block h-4 rounded-[0.125rem] md:h-5"
                style={{ backgroundColor: heat(day.busiest ? count / day.busiest.count : 0) }}
              />
            ))}
          </Fragment>
        ))}
        <HourAxis label={label} />
      </div>
    </div>
  );
}

export function GroupHours({ theirs, ours }: { theirs: WeekHours; ours: WeekHours | null }) {
  const { t } = useTranslation();
  return (
    <InfoSection title={t('travel.pilot.hours.title')}>
      <div className="space-y-3">
        <HoursCompared
          rows={[
            { label: ours ? t('killReport.versus.them') : '', weekHours: theirs },
            ...(ours ? [{ label: t('killReport.versus.you'), weekHours: ours }] : []),
          ]}
        />
        <InfoFold title={t('killReport.byWeekday')} summary={useBusiestText(theirs)} keepSummary>
          <WeekGrid weekHours={theirs} subject="group" />
        </InfoFold>
      </div>
    </InfoSection>
  );
}
