import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import type { DramaSeries, PortfolioMetrics } from '../types/drama';
import { formatCompactViews, formatUsd } from '../lib/monetization';

interface MonetizationViewProps {
  dramas: DramaSeries[];
  metrics: PortfolioMetrics;
  onUpdatePrice: (seriesId: string, priceCents: number) => Promise<void>;
  onSimulateViral: (seriesId: string) => Promise<void>;
  onOpenSeries: (seriesId: string) => void;
  onOpenPayouts: () => void;
}

export const MonetizationView: React.FC<MonetizationViewProps> = ({
  dramas,
  metrics,
  onUpdatePrice,
  onSimulateViral,
  onOpenSeries,
  onOpenPayouts,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [tropeFilter, setTropeFilter] = useState<string>('All');
  const [busySeriesId, setBusySeriesId] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const tropes = useMemo(() => {
    const unique = Array.from(new Set(dramas.map((d) => d.trope)));
    return ['All', ...unique];
  }, [dramas]);

  const filteredDramas = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dramas.filter((d) => {
      const matchesTrope = tropeFilter === 'All' || d.trope === tropeFilter;
      const matchesQuery =
        !q ||
        d.title.toLowerCase().includes(q) ||
        d.trope.toLowerCase().includes(q);
      return matchesTrope && matchesQuery;
    });
  }, [dramas, searchQuery, tropeFilter]);

  async function handlePriceChange(
    seriesId: string,
    newPriceCents: number,
  ): Promise<void> {
    setBusySeriesId(seriesId);
    setStatusNote(null);
    try {
      await onUpdatePrice(seriesId, newPriceCents);
      setStatusNote(`Updated episode paywall price to ${formatUsd(newPriceCents)}.`);
    } finally {
      setBusySeriesId(null);
    }
  }

  async function handleBoost(seriesId: string, title: string): Promise<void> {
    setBusySeriesId(seriesId);
    setStatusNote(null);
    try {
      await onSimulateViral(seriesId);
      setStatusNote(
        `Simulated +10K viral views on "${title}". Ad RPM and organic unlocks added to your balance.`,
      );
    } finally {
      setBusySeriesId(null);
    }
  }

  return (
    <section
      aria-label="Monetization and Revenue Analytics"
      className="mx-auto max-w-[1440px] space-y-8 px-4 py-6 sm:px-6 lg:px-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Creator Monetization
          </h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            85% creator revenue share on paid episode unlocks and viewer tips, plus $4.20 RPM viral ad share.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenPayouts}
          className="flex min-h-[40px] items-center gap-2 rounded-lg bg-[#E5A93C] px-4 py-2 text-xs font-semibold text-[#090A0D] transition-colors hover:bg-[#EEB955]"
        >
          <span>Cash Out {formatUsd(metrics.availableBalanceCents)}</span>
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Full-width 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.08] sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-[#101218] p-5">
          <p className="text-xs font-medium text-[#9CA3AF]">
            Available to Cash Out
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-[#E5A93C] tabular-nums">
            {formatUsd(metrics.availableBalanceCents)}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] tabular-nums">
            {formatUsd(metrics.totalPaidOutCents)} paid to Stripe
          </p>
        </div>

        <div className="bg-[#101218] p-5">
          <p className="text-xs font-medium text-[#9CA3AF]">
            Lifetime Creator Net
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            {formatUsd(metrics.totalCreatorNetCents)}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] tabular-nums">
            {formatUsd(metrics.totalGrossCents)} gross revenue
          </p>
        </div>

        <div className="bg-[#101218] p-5">
          <p className="text-xs font-medium text-[#9CA3AF]">
            Unlocks &amp; Fan Tips Net
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            {formatUsd(metrics.unlockAndTipNetCents)}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] tabular-nums">
            {metrics.totalUnlocks} paid episode unlocks
          </p>
        </div>

        <div className="bg-[#101218] p-5">
          <p className="text-xs font-medium text-[#9CA3AF]">
            Viral Ad RPM Earnings
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            {formatUsd(metrics.adRevenueCents)}
          </p>
          <p className="mt-1 text-xs text-[#6B7280] tabular-nums">
            {formatCompactViews(metrics.totalViews)} total series views
          </p>
        </div>
      </div>

      {/* Filter Toolbar & Series Revenue Table */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
              aria-hidden="true"
            />
            <label htmlFor="monetization-search" className="sr-only">
              Search drama series
            </label>
            <input
              id="monetization-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter series by title or trope..."
              className="min-h-[40px] w-full rounded-lg border border-white/10 bg-[#101218] pr-3.5 pl-9 text-sm text-white placeholder-[#6B7280] focus:border-[#E5A93C] focus:outline-none"
            />
          </div>

          <div
            role="group"
            aria-label="Filter by drama trope"
            className="flex flex-wrap items-center gap-1 rounded-lg border border-white/[0.08] bg-[#101218] p-1"
          >
            {tropes.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTropeFilter(t)}
                className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  tropeFilter === t
                    ? 'bg-white/10 text-white'
                    : 'text-[#9CA3AF] hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {statusNote && (
          <p
            role="status"
            className="rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 px-4 py-2.5 text-xs text-[#86EFAC]"
          >
            {statusNote}
          </p>
        )}

        <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#101218]">
          <table className="w-full min-w-[780px] border-collapse text-left">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs font-medium text-[#9CA3AF]">
                <th className="px-4 py-3">Series</th>
                <th className="px-4 py-3">Trope</th>
                <th className="px-4 py-3 text-right">Views</th>
                <th className="px-4 py-3 text-right">Unlocks</th>
                <th className="px-4 py-3 text-right">Paywall Price</th>
                <th className="px-4 py-3 text-right">Creator Net</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-sm">
              {filteredDramas.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-10 text-center text-sm text-[#9CA3AF]"
                  >
                    No drama series match your filter. Clear search or generate a new series in AI Studio.
                  </td>
                </tr>
              ) : (
                filteredDramas.map((drama) => {
                  const totalEpUnlocks = drama.episodes.reduce(
                    (sum, ep) => sum + ep.unlockCount,
                    0,
                  );
                  const isRowBusy = busySeriesId === drama.id;
                  return (
                    <tr
                      key={drama.id}
                      className="transition-colors hover:bg-white/[0.02]"
                    >
                      <td className="px-4 py-3 font-medium text-white">
                        <button
                          type="button"
                          onClick={() => onOpenSeries(drama.id)}
                          className="text-left hover:text-[#E5A93C] hover:underline"
                        >
                          {drama.title}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs text-[#9CA3AF]">
                        {drama.trope}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-[#D1D5DB] tabular-nums">
                        {formatCompactViews(drama.views)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-[#D1D5DB] tabular-nums">
                        {totalEpUnlocks}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <label
                          htmlFor={`price-${drama.id}`}
                          className="sr-only"
                        >
                          Paywall price for {drama.title}
                        </label>
                        <select
                          id={`price-${drama.id}`}
                          disabled={isRowBusy}
                          value={drama.episodePriceCents}
                          onChange={(e) =>
                            handlePriceChange(drama.id, Number(e.target.value))
                          }
                          className="min-h-[34px] rounded-md border border-white/10 bg-[#090A0D] px-2.5 py-1 font-mono text-xs text-white tabular-nums focus:border-[#E5A93C] focus:outline-none"
                        >
                          <option value={99}>$0.99</option>
                          <option value={149}>$1.49</option>
                          <option value={199}>$1.99</option>
                          <option value={249}>$2.49</option>
                          <option value={299}>$2.99</option>
                          <option value={499}>$4.99</option>
                        </select>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#22C55E] tabular-nums">
                        {formatUsd(drama.creatorNetCents)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={isRowBusy}
                          onClick={() => handleBoost(drama.id, drama.title)}
                          className="min-h-[34px] rounded-md border border-[#E5A93C]/40 bg-[#E5A93C]/10 px-3 py-1 text-xs font-medium text-[#E5A93C] transition-colors hover:bg-[#E5A93C]/20 disabled:opacity-50"
                        >
                          {isRowBusy ? 'Updating...' : 'Surge +10K'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
};
