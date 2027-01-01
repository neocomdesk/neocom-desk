import { createLocalSetting } from '@/lib/useLocalSetting';

export const SHIP_MODEL_CHOICES = ['animated', 'still', 'off'] as const;
export type ShipModelChoice = (typeof SHIP_MODEL_CHOICES)[number];

export const useShipModel = createLocalSetting<ShipModelChoice>({
  key: 'shipModel',
  defaultValue: 'animated',
  parse: (raw) => SHIP_MODEL_CHOICES.find((choice) => choice === raw) ?? null,
});
