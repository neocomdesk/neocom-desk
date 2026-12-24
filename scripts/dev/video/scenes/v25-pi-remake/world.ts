import type { Page } from '@playwright/test';
import { openWorld, type WorldOptions } from '../../world/world';

export async function openPiRemake(
  page: Page,
  path: string,
  options: WorldOptions = {}
): Promise<void> {
  await openWorld(page, path, { warm: false, pi: true, ...options });
}
