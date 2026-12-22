import { COARSE_POINTER_QUERY } from '@/lib/useMediaQuery';

export const BOOT_TIP_KEYS = [
  'boot.tips.commandPalette',
  'boot.tips.shortcutsList',
  'boot.tips.pageKeys',
  'boot.tips.pasteFit',
  'boot.tips.pasteLocal',
  'boot.tips.pasteBack',
  'boot.tips.backup',
  'boot.tips.timeFormat',
  'boot.tips.textSize',
  'boot.tips.numberFormat',
  'boot.tips.selfUpdate',
] as const;

export type BootTipKey = (typeof BOOT_TIP_KEYS)[number];

export const BOOT_TIP_DELAY_MS = 400;
export const BOOT_TIP_ROTATE_MS = 5000;

const KEYBOARD_TIPS: ReadonlySet<BootTipKey> = new Set([
  'boot.tips.commandPalette',
  'boot.tips.shortcutsList',
  'boot.tips.pageKeys',
  'boot.tips.pasteFit',
  'boot.tips.pasteLocal',
]);

function tipPool(): readonly BootTipKey[] {
  return globalThis.matchMedia?.(COARSE_POINTER_QUERY).matches
    ? BOOT_TIP_KEYS.filter((key) => !KEYBOARD_TIPS.has(key))
    : BOOT_TIP_KEYS;
}

function pick(tips: readonly BootTipKey[], random: () => number): BootTipKey {
  return tips[Math.min(Math.floor(random() * tips.length), tips.length - 1)];
}

export function pickBootTip(random: () => number = Math.random): BootTipKey {
  return pick(tipPool(), random);
}

export function nextBootTip(current: BootTipKey, random: () => number = Math.random): BootTipKey {
  return pick(
    tipPool().filter((key) => key !== current),
    random
  );
}

let pageLoadTip: BootTipKey | undefined;

export function getBootTip(): BootTipKey {
  pageLoadTip ??= pickBootTip();
  return pageLoadTip;
}

export function resetBootTip(): void {
  pageLoadTip = undefined;
}
