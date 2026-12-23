import { afterEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import i18n from '@/i18n';
import { useTimeFormat } from '@/lib/timeFormat';
import { formatCalendarTimestamp } from '@/lib/timestamp';
import { BusyUntil } from './BusyUntil';

const END = Date.UTC(2026, 9, 18, 23, 30);
const ORIGINAL_TZ = process.env.TZ;

afterEach(async () => {
  process.env.TZ = ORIGINAL_TZ;
  useTimeFormat.setState({ value: 'local' });
  await i18n.changeLanguage('en');
});

describe('BusyUntil', () => {
  it.each(['en', 'de', 'ja', 'ru'])('follows the Time format setting in %s', async (language) => {
    process.env.TZ = 'Pacific/Auckland';
    await i18n.changeLanguage(language);
    const local = formatCalendarTimestamp(new Date(END), 'Pacific/Auckland');
    const eve = formatCalendarTimestamp(new Date(END), 'UTC');
    expect(local).not.toBe(eve);

    useTimeFormat.setState({ value: 'local' });
    const { container, rerender } = render(<BusyUntil endMs={END} />);
    expect(container).toHaveTextContent(local);
    useTimeFormat.setState({ value: 'eve' });
    rerender(<BusyUntil endMs={END} />);
    expect(container).toHaveTextContent(eve);
  });
});
