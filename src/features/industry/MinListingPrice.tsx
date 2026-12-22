import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, FieldError, TextInput } from '@/components/ui';
import { LiveStatus } from '@/components/ui/LiveStatus';
import * as Icon from '@/components/ui/icons';
import { minListingPrice } from '@/engine/industry/minListingPrice';
import { priceClipboardText } from '@/features/market/priceClipboardText';
import type { ResolvedStandings } from '@/engine/market/standings';
import { writeToClipboard } from '@/lib/clipboard';
import { formatIsk } from '@/lib/isk';
import { parsePercent } from '@/lib/parsePercent';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { formatPercent } from './format';

interface MinListingPriceProps {
  totalCost: number | null;
  quantity: number;
  accountingLevel: number;
  brokerRelationsLevel: number;
  standing?: ResolvedStandings;
  hubName: string;
  hubSellPrice: number | null;
}

const formatPrice = (price: number) => formatIsk(price, Number.isInteger(price) ? 0 : 2);

export function MinListingPrice({ hubName, hubSellPrice, ...inputs }: MinListingPriceProps) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const errorId = useId();
  const { copied, flash } = useCopyFeedback<'copied' | 'failed'>(2000);
  const solved =
    text.trim() === ''
      ? null
      : minListingPrice({
          ...inputs,
          targetMarginPct: parsePercent(text.replace('%', '')) ?? Number.NaN,
        });
  const blocked =
    inputs.totalCost === null ? 'missingCosts' : inputs.quantity > 0 ? null : 'noOutput';
  const reason = solved?.ok === false ? solved.reason : solved ? null : blocked;
  const answer = solved?.ok
    ? t('industry.listingPrice.perUnit', { price: formatPrice(solved.price) })
    : null;
  const copy = (price: number) =>
    writeToClipboard(priceClipboardText(price)).then(
      () => flash('copied'),
      () => flash('failed')
    );

  return (
    <div className="relative space-y-2">
      <p>{t('industry.listingPrice.intro')}</p>
      <label className="flex flex-wrap items-center gap-2">
        <span className="text-text-dim">{t('industry.listingPrice.target')}</span>
        <TextInput
          size="sm"
          inputMode="decimal"
          aria-invalid={reason === 'invalidTarget'}
          aria-describedby={reason ? errorId : undefined}
          className="w-20 text-right tabular-nums"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <span aria-hidden="true" className="text-text-dim">
          %
        </span>
      </label>
      {reason === 'invalidTarget' && (
        <FieldError id={errorId} className="block">
          {t('industry.listingPrice.invalidTarget')}
        </FieldError>
      )}
      {reason && reason !== 'invalidTarget' && (
        <p id={errorId} className="text-warning">
          {t(`industry.listingPrice.${reason}`)}
        </p>
      )}
      <LiveStatus>
        {reason && reason !== 'invalidTarget' ? t(`industry.listingPrice.${reason}`) : null}
      </LiveStatus>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-base font-semibold tabular-nums">{answer ?? '—'}</p>
        <LiveStatus>{answer}</LiveStatus>
        <Button
          size="sm"
          disabled={!solved?.ok}
          onClick={solved?.ok ? () => void copy(solved.price) : undefined}
        >
          <Icon.CopyToClipboard size={Icon.ICON_SIZE.sm} aria-hidden="true" />
          {copied === 'copied'
            ? t('industry.listingPrice.copied')
            : copied === 'failed'
              ? t('industry.listingPrice.copyFailed')
              : t('industry.listingPrice.copy')}
        </Button>
      </div>
      {solved?.ok && (
        <>
          <p className="text-text-dim">
            {t('industry.listingPrice.achieved', { value: formatPercent(solved.marginPct) })}
          </p>
          <p className="text-text-dim">
            {hubSellPrice === null
              ? t('industry.listingPrice.noHubPrice', { hub: hubName })
              : t(
                  solved.price > hubSellPrice
                    ? 'industry.listingPrice.overHub'
                    : solved.price < hubSellPrice
                      ? 'industry.listingPrice.underHub'
                      : 'industry.listingPrice.atHub',
                  {
                    hub: hubName,
                    price: formatPrice(hubSellPrice),
                    value: formatPercent(
                      (Math.abs(solved.price - hubSellPrice) / hubSellPrice) * 100
                    ),
                  }
                )}
          </p>
        </>
      )}
    </div>
  );
}
