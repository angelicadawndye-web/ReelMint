import type {
  DramaSeries,
  MonetizationLedgerEntry,
  PortfolioMetrics,
} from '../types/drama.ts';

export const CREATOR_REVENUE_SHARE = 0.85;
export const STRIPE_INSTANT_FEE_RATE = 0.015;
export const MIN_CASHOUT_CENTS = 1000; // $10.00 minimum payout
export const VIRAL_AD_RPM_CENTS = 420; // $4.20 per 1,000 views creator RPM
export const ORGANIC_UNLOCK_CONVERSION_RATE = 0.012; // 1.2% of viral surge viewers unlock a paid episode

export function calculateCreatorNetCents(grossCents: number): {
  grossCents: number;
  platformFeeCents: number;
  netCreatorCents: number;
} {
  const safeGross = Math.max(0, Math.round(grossCents));
  const netCreatorCents = Math.round(safeGross * CREATOR_REVENUE_SHARE);
  const platformFeeCents = safeGross - netCreatorCents;
  return {
    grossCents: safeGross,
    platformFeeCents,
    netCreatorCents,
  };
}

export function calculateCashoutBreakdown(
  amountCents: number,
  speed: 'standard' | 'instant',
): {
  grossCents: number;
  feeCents: number;
  netDepositCents: number;
} {
  const safeGross = Math.max(0, Math.round(amountCents));
  const feeCents =
    speed === 'instant' ? Math.round(safeGross * STRIPE_INSTANT_FEE_RATE) : 0;
  const netDepositCents = Math.max(0, safeGross - feeCents);
  return {
    grossCents: safeGross,
    feeCents,
    netDepositCents,
  };
}

export function validateCashoutRequest(
  amountCents: number,
  availableBalanceCents: number,
  accountConnected: boolean,
): { valid: boolean; error?: string } {
  if (!accountConnected) {
    return {
      valid: false,
      error: 'Connect your Stripe Express payout account before cashing out.',
    };
  }
  if (!Number.isFinite(amountCents) || amountCents <= 0) {
    return {
      valid: false,
      error: 'Enter a valid payout amount greater than $0.00.',
    };
  }
  if (Math.round(amountCents) < MIN_CASHOUT_CENTS) {
    return {
      valid: false,
      error: 'Minimum Stripe cash-out is $10.00.',
    };
  }
  if (Math.round(amountCents) > availableBalanceCents) {
    return {
      valid: false,
      error: 'Requested cash-out exceeds your available creator balance.',
    };
  }
  return { valid: true };
}

export function calculateViralSurgeEarnings(
  viewsAdded: number,
  episodePriceCents: number,
  lockedEpisodesCount: number,
): {
  viewsAdded: number;
  adRevenueCents: number;
  estimatedUnlocks: number;
  unlockGrossCents: number;
  unlockCreatorNetCents: number;
  totalCreatorNetCents: number;
} {
  const safeViews = Math.max(0, Math.round(viewsAdded));
  const adRevenueCents = Math.round((safeViews / 1000) * VIRAL_AD_RPM_CENTS);
  const estimatedUnlocks =
    lockedEpisodesCount > 0
      ? Math.max(1, Math.round((safeViews / 1000) * 1.4))
      : 0;
  const unlockGrossCents = estimatedUnlocks * Math.max(0, episodePriceCents);
  const unlockCreatorNetCents = calculateCreatorNetCents(unlockGrossCents).netCreatorCents;
  return {
    viewsAdded: safeViews,
    adRevenueCents,
    estimatedUnlocks,
    unlockGrossCents,
    unlockCreatorNetCents,
    totalCreatorNetCents: adRevenueCents + unlockCreatorNetCents,
  };
}

export function computePortfolioMetrics(
  dramas: DramaSeries[],
  ledger: MonetizationLedgerEntry[],
): PortfolioMetrics {
  let totalGrossCents = 0;
  let totalCreatorNetCents = 0;
  let totalPaidOutCents = 0;
  let adRevenueCents = 0;
  let unlockAndTipNetCents = 0;

  for (const entry of ledger) {
    if (entry.type === 'stripe_cashout') {
      totalPaidOutCents += Math.abs(entry.grossCents);
    } else {
      totalGrossCents += entry.grossCents;
      totalCreatorNetCents += entry.netCents;
      if (entry.type === 'viral_ad_rpm') {
        adRevenueCents += entry.netCents;
      } else {
        unlockAndTipNetCents += entry.netCents;
      }
    }
  }

  let totalViews = 0;
  let totalUnlocks = 0;
  for (const drama of dramas) {
    totalViews += drama.views;
    for (const ep of drama.episodes) {
      totalUnlocks += ep.unlockCount;
    }
  }

  const availableBalanceCents = Math.max(
    0,
    totalCreatorNetCents - totalPaidOutCents,
  );

  return {
    availableBalanceCents,
    totalCreatorNetCents,
    totalGrossCents,
    totalPaidOutCents,
    totalViews,
    totalUnlocks,
    adRevenueCents,
    unlockAndTipNetCents,
  };
}

export function formatUsd(cents: number): string {
  const negative = cents < 0;
  const absDollars = Math.abs(cents) / 100;
  return `${negative ? '-' : ''}$${absDollars.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatCompactViews(views: number): string {
  if (views >= 1_000_000) {
    return `${(views / 1_000_000).toFixed(1)}M`;
  }
  if (views >= 1_000) {
    return `${(views / 1_000).toFixed(1)}K`;
  }
  return String(views);
}
