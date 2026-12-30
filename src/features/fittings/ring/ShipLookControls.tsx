import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Slider } from '@/components/ui';
import type { ShipLookScale } from './hologramRuntime';
import { bearingFrom, bearingOf, dirtWord, type ShipLook } from './shipLook';

export interface ShipLookSettings {
  look: ShipLook;
  scale: ShipLookScale;
  hasDirt: boolean;
  onChange: (part: Partial<ShipLook>) => void;
  onReset: () => void;
}

export function ShipLookControls({ look, scale, hasDirt, onChange, onReset }: ShipLookSettings) {
  const { t } = useTranslation();
  const sun = look.sun ?? scale.sun;
  const dirt = look.dirt ?? scale.dirt.usual;
  const bearing = bearingOf(sun.direction);
  const height = Math.round(sun.height);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-sm">
        <LookSlider
          label={t('fittings.ring.light.direction')}
          value={bearing}
          text={t('fittings.ring.light.degrees', { value: bearing })}
          min={-180}
          max={180}
          onChange={(next) => onChange({ sun: { ...sun, direction: bearingFrom(next) } })}
        />
        <LookSlider
          label={t('fittings.ring.light.height')}
          value={height}
          text={t('fittings.ring.light.degrees', { value: height })}
          min={-90}
          max={90}
          onChange={(next) => onChange({ sun: { ...sun, height: next } })}
        />
        {hasDirt && (
          <LookSlider
            label={t('fittings.ring.light.dirt')}
            value={dirt}
            text={t(`fittings.ring.light.dirtLevel.${dirtWord(dirt, scale.dirt.usual)}`)}
            min={scale.dirt.cleanest}
            max={scale.dirt.dirtiest}
            step={0.1}
            onChange={(next) => onChange({ dirt: next })}
          />
        )}
      </div>
      <div className="flex justify-end">
        <Button size="sm" disabled={look.sun === null && look.dirt === null} onClick={onReset}>
          {t('fittings.ring.light.reset')}
        </Button>
      </div>
    </div>
  );
}

function LookSlider({
  label,
  value,
  text,
  onChange,
  ...range
}: {
  label: ReactNode;
  value: number;
  text: string;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <Slider
        id={id}
        {...range}
        value={value}
        valueText={text}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
      <span aria-hidden="true" className="min-w-10 text-right text-xs text-text-dim tabular-nums">
        {text}
      </span>
    </>
  );
}
