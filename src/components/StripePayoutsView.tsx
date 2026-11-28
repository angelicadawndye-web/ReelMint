import React, { useMemo, useState } from 'react';
import { Banknote, CheckCircle2, ExternalLink, Landmark, Search } from 'lucide-react';
import type {
  MonetizationLedgerEntry,
  PortfolioMetrics,
  StripePayoutAccount,
} from '../types/drama';
import {
  calculateCashoutBreakdown,
  formatUsd,
  MIN_CASHOUT_CENTS,
} from '../lib/monetization';

interface StripePayoutsViewProps {
  stripeAccount: StripePayoutAccount;
  stripeConfigured: boolean;
  metrics: PortfolioMetrics;
  ledger: MonetizationLedgerEntry[];
  onRefreshState: () => Promise<void>;
}

export const StripePayoutsView: React.FC<StripePayoutsViewProps> = ({
  stripeAccount,
  stripeConfigured,
  metrics,
  ledger,
  onRefreshState,
}) => {
  const [email, setEmail] = useState(stripeAccount.email || '');
  const [country, setCountry] = useState(stripeAccount.country || 'US');
  const [bankLast4, setBankLast4] = useState(stripeAccount.bankLast4 || '4242');
  const [showEditAccount, setShowEditAccount] = useState(!stripeAccount.connected);
  const [connectBusy, setConnectBusy] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  const [amountInput, setAmountInput] = useState(() =>
    metrics.availableBalanceCents >= MIN_CASHOUT_CENTS
      ? (metrics.availableBalanceCents / 100).toFixed(2)
      : '25.00',
  );
  const [speed, setSpeed] = useState<'standard' | 'instant'>('standard');
  const [cashoutBusy, setCashoutBusy] = useState(false);
  const [cashoutError, setCashoutError] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<MonetizationLedgerEntry | null>(
    null,
  );

  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'earnings' | 'payouts'>(
    'all',
  );
  const [ledgerSearch, setLedgerSearch] = useState('');

  const parsedAmountCents = Math.round((Number(amountInput) || 0) * 100);
  const breakdown = calculateCashoutBreakdown(parsedAmountCents, speed);

  const filteredLedger = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return ledger.filter((entry) => {
      const matchesTab =
        ledgerFilter === 'all' ||
        (ledgerFilter === 'payouts' && entry.type === 'stripe_cashout') ||
        (ledgerFilter === 'earnings' && entry.type !== 'stripe_cashout');
      const matchesQuery =
        !q ||
        entry.description.toLowerCase().includes(q) ||
        (entry.seriesTitle ?? '').toLowerCase().includes(q) ||
        (entry.stripeReferenceId ?? '').toLowerCase().includes(q);
      return matchesTab && matchesQuery;
    });
  }, [ledger, ledgerFilter, ledgerSearch]);

  async function handleConnectStripe(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setConnectError(null);
    if (!email.trim() || !email.includes('@')) {
      setConnectError('Enter a valid email address for Stripe Express payouts.');
      return;
    }

    setConnectBusy(true);
    try {
      const res = await fetch('/api/stripe/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          country,
          bankLast4,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to connect Stripe account.');
      }
      await onRefreshState();
      setShowEditAccount(false);
    } catch (err) {
      setConnectError(
        err instanceof Error ? err.message : 'Stripe connection failed.',
      );
    } finally {
      setConnectBusy(false);
    }
  }

  async function handleCashoutSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setCashoutError(null);
    setLastReceipt(null);

    if (!stripeAccount.connected) {
      setCashoutError(
        'Connect your Stripe payout account first before requesting a cash-out.',
      );
      return;
    }
    if (!Number.isFinite(parsedAmountCents) || parsedAmountCents < MIN_CASHOUT_CENTS) {
      setCashoutError('Minimum cash-out amount is $10.00.');
      return;
    }
    if (parsedAmountCents > metrics.availableBalanceCents) {
      setCashoutError(
        `Requested amount exceeds your available balance of ${formatUsd(metrics.availableBalanceCents)}.`,
      );
      return;
    }

    setCashoutBusy(true);
    try {
      const res = await fetch('/api/stripe/cashout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountCents: parsedAmountCents,
          speed,
        }),
      });
      const data = (await res.json()) as {
        payout?: MonetizationLedgerEntry;
        error?: string;
      };
      if (!res.ok || !data.payout) {
        throw new Error(data.error || 'Stripe cash-out failed.');
      }
      await onRefreshState();
      setLastReceipt(data.payout);
      const nextAvail = Math.max(
        0,
        metrics.availableBalanceCents - parsedAmountCents,
      );
      setAmountInput(
        nextAvail >= MIN_CASHOUT_CENTS ? (nextAvail / 100).toFixed(2) : '0.00',
      );
    } catch (err) {
      setCashoutError(
        err instanceof Error ? err.message : 'Stripe cash-out failed.',
      );
    } finally {
      setCashoutBusy(false);
    }
  }

  return (
    <section
      aria-label="Stripe Creator Payouts"
      className="mx-auto max-w-[1440px] space-y-8 px-4 py-6 sm:px-6 lg:px-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">
            Stripe Cash Out &amp; Payouts
          </h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            {stripeConfigured
              ? 'Live Stripe Connect Express integration active via server credentials.'
              : 'Sandbox Payout Ledger active. Add STRIPE_SECRET_KEY in Settings > Secrets to switch transfers to live Stripe Express.'}
          </p>
        </div>

        <div className="text-left sm:text-right">
          <p className="text-xs text-[#9CA3AF]">Available Balance</p>
          <p
            data-testid="available-balance"
            className="font-mono text-3xl font-semibold text-[#E5A93C] tabular-nums"
          >
            {formatUsd(metrics.availableBalanceCents)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[440px_1fr]">
        {/* Left: Stripe Account Connection + Cash Out Form */}
        <div className="space-y-6">
          {/* 1. Stripe Account Card */}
          <div className="rounded-xl border border-white/[0.08] bg-[#101218] p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Landmark
                  className="h-5 w-5 text-[#E5A93C]"
                  aria-hidden="true"
                />
                <h2 className="font-display text-lg font-semibold text-white">
                  Stripe Payout Account
                </h2>
              </div>

              {stripeAccount.connected && !showEditAccount && (
                <button
                  type="button"
                  onClick={() => setShowEditAccount(true)}
                  className="text-xs font-medium text-[#9CA3AF] underline underline-offset-4 hover:text-white"
                >
                  Edit
                </button>
              )}
            </div>

            {stripeAccount.connected && !showEditAccount ? (
              <div className="mt-4 space-y-2 border-t border-white/[0.06] pt-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#9CA3AF]">Status</span>
                  <span className="flex items-center gap-1.5 font-medium text-[#22C55E]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Connected ({stripeAccount.mode === 'live' ? 'Live Stripe' : 'Sandbox Express'})
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#9CA3AF]">Account ID</span>
                  <span className="font-mono text-white">
                    {stripeAccount.accountId}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#9CA3AF]">Payout Email</span>
                  <span className="text-white">{stripeAccount.email}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#9CA3AF]">Destination Bank</span>
                  <span className="font-mono text-white">
                    {stripeAccount.country} · Checking •••• {stripeAccount.bankLast4}
                  </span>
                </div>
                {stripeAccount.onboardingUrl && (
                  <a
                    href={stripeAccount.onboardingUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 font-medium text-[#E5A93C] underline"
                  >
                    <span>Complete Stripe Identity Verification</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            ) : (
              <form onSubmit={handleConnectStripe} className="mt-4 space-y-4">
                <div>
                  <label
                    htmlFor="stripe-email"
                    className="block text-xs font-medium text-[#D1D5DB]"
                  >
                    Creator Payout Email
                  </label>
                  <input
                    id="stripe-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="creator@studio.com"
                    className="mt-1.5 min-h-[40px] w-full rounded-lg border border-white/10 bg-[#090A0D] px-3.5 py-2 text-sm text-white placeholder-[#6B7280] focus:border-[#E5A93C] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="stripe-country"
                      className="block text-xs font-medium text-[#D1D5DB]"
                    >
                      Country
                    </label>
                    <select
                      id="stripe-country"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="mt-1.5 min-h-[40px] w-full rounded-lg border border-white/10 bg-[#090A0D] px-3 py-2 text-sm text-white focus:border-[#E5A93C] focus:outline-none"
                    >
                      <option value="US">United States (US)</option>
                      <option value="CA">Canada (CA)</option>
                      <option value="GB">United Kingdom (GB)</option>
                      <option value="AU">Australia (AU)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="stripe-bank"
                      className="block text-xs font-medium text-[#D1D5DB]"
                    >
                      Bank Last 4 Digits
                    </label>
                    <input
                      id="stripe-bank"
                      type="text"
                      maxLength={4}
                      value={bankLast4}
                      onChange={(e) => setBankLast4(e.target.value)}
                      className="mt-1.5 min-h-[40px] w-full rounded-lg border border-white/10 bg-[#090A0D] px-3.5 py-2 font-mono text-sm text-white focus:border-[#E5A93C] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={connectBusy}
                  className="min-h-[42px] w-full rounded-lg border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/[0.12] disabled:opacity-50"
                >
                  {connectBusy
                    ? 'Connecting Stripe Express...'
                    : 'Connect Stripe Payout Account'}
                </button>

                {connectError && (
                  <p
                    role="alert"
                    className="rounded-lg border border-[#E11D48]/40 bg-[#E11D48]/10 px-3 py-2 text-xs text-[#FDA4AF]"
                  >
                    {connectError}
                  </p>
                )}
              </form>
            )}
          </div>

          {/* 2. Cash Out Form */}
          <div className="rounded-xl border border-white/[0.08] bg-[#101218] p-6">
            <div className="flex items-center gap-2.5">
              <Banknote
                className="h-5 w-5 text-[#E5A93C]"
                aria-hidden="true"
              />
              <h2 className="font-display text-lg font-semibold text-white">
                Cash Out to Stripe
              </h2>
            </div>

            <form onSubmit={handleCashoutSubmit} className="mt-4 space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="cashout-amount"
                    className="block text-xs font-medium text-[#D1D5DB]"
                  >
                    Amount (USD)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setAmountInput(
                        (metrics.availableBalanceCents / 100).toFixed(2),
                      )
                    }
                    className="text-xs font-medium text-[#E5A93C] hover:underline"
                  >
                    Use Max ({formatUsd(metrics.availableBalanceCents)})
                  </button>
                </div>
                <input
                  id="cashout-amount"
                  type="number"
                  step="0.01"
                  min="10"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-white/10 bg-[#090A0D] px-3.5 py-2 font-mono text-base font-semibold text-white tabular-nums focus:border-[#E5A93C] focus:outline-none"
                />
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-[#D1D5DB]">
                  Payout Speed
                </p>
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-white/[0.08] bg-[#090A0D] p-1">
                  <button
                    type="button"
                    onClick={() => setSpeed('standard')}
                    className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      speed === 'standard'
                        ? 'bg-[#171A23] text-white'
                        : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    Standard · Free
                  </button>
                  <button
                    type="button"
                    onClick={() => setSpeed('instant')}
                    className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      speed === 'instant'
                        ? 'bg-[#171A23] text-white'
                        : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    Instant · 1.5% fee
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-white/[0.06] pt-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#9CA3AF]">Requested Cash-Out</span>
                  <span className="font-mono text-white tabular-nums">
                    {formatUsd(breakdown.grossCents)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#9CA3AF]">Stripe Payout Fee</span>
                  <span className="font-mono text-[#9CA3AF] tabular-nums">
                    -{formatUsd(breakdown.feeCents)}
                  </span>
                </div>
                <div className="flex justify-between pt-1 text-sm font-semibold">
                  <span className="text-white">Net Bank Deposit</span>
                  <span className="font-mono text-[#22C55E] tabular-nums">
                    {formatUsd(breakdown.netDepositCents)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={cashoutBusy}
                className="min-h-[44px] w-full rounded-lg bg-[#E5A93C] px-4 py-2.5 text-sm font-semibold text-[#090A0D] transition-colors hover:bg-[#EEB955] disabled:opacity-60"
              >
                {cashoutBusy
                  ? 'Sending Payout to Stripe...'
                  : 'Cash Out to Stripe'}
              </button>

              {cashoutError && (
                <p
                  role="alert"
                  className="rounded-lg border border-[#E11D48]/40 bg-[#E11D48]/10 px-3.5 py-2.5 text-xs text-[#FDA4AF]"
                >
                  {cashoutError}
                </p>
              )}

              {lastReceipt && (
                <div
                  role="status"
                  className="rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 p-3.5 text-xs text-[#86EFAC]"
                >
                  <p className="font-semibold">
                    Payout Initiated · {formatUsd(Math.abs(lastReceipt.netCents))}
                  </p>
                  <p className="mt-1 font-mono text-[11px]">
                    Reference: {lastReceipt.stripeReferenceId}
                  </p>
                </div>
              )}
            </form>
          </div>
        </div>

        {/* Right: Complete Revenue & Stripe Payout Ledger */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div
              role="group"
              aria-label="Filter ledger activity"
              className="flex items-center gap-1 rounded-lg border border-white/[0.08] bg-[#101218] p-1"
            >
              {[
                { id: 'all', label: 'All Activity' },
                { id: 'earnings', label: 'Earnings' },
                { id: 'payouts', label: 'Stripe Cash-Outs' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() =>
                    setLedgerFilter(tab.id as 'all' | 'earnings' | 'payouts')
                  }
                  className={`min-h-[34px] rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    ledgerFilter === tab.id
                      ? 'bg-white/10 text-white'
                      : 'text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
                aria-hidden="true"
              />
              <label htmlFor="ledger-search" className="sr-only">
                Search ledger transactions
              </label>
              <input
                id="ledger-search"
                type="search"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Search reference or title..."
                className="min-h-[38px] w-full rounded-lg border border-white/10 bg-[#101218] pr-3 pl-9 text-xs text-white placeholder-[#6B7280] focus:border-[#E5A93C] focus:outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#101218]">
            <table className="w-full min-w-[660px] border-collapse text-left">
              <thead>
                <tr className="border-b border-white/[0.08] text-xs font-medium text-[#9CA3AF]">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Transaction</th>
                  <th className="px-4 py-3 text-right">Gross</th>
                  <th className="px-4 py-3 text-right">Fee</th>
                  <th className="px-4 py-3 text-right">Net</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-xs">
                {filteredLedger.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-10 text-center text-sm text-[#9CA3AF]"
                    >
                      No ledger entries match your filter.
                    </td>
                  </tr>
                ) : (
                  filteredLedger.map((entry) => {
                    const isPayout = entry.type === 'stripe_cashout';
                    return (
                      <tr
                        key={entry.id}
                        className="transition-colors hover:bg-white/[0.02]"
                      >
                        <td className="px-4 py-3 font-mono text-[#9CA3AF] tabular-nums whitespace-nowrap">
                          {new Date(entry.createdAt).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-white">
                            {entry.description}
                          </p>
                          {(entry.seriesTitle || entry.stripeReferenceId) && (
                            <p className="mt-0.5 font-mono text-[11px] text-[#6B7280]">
                              {entry.seriesTitle ?? entry.stripeReferenceId}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[#D1D5DB] tabular-nums whitespace-nowrap">
                          {formatUsd(entry.grossCents)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[#6B7280] tabular-nums whitespace-nowrap">
                          {formatUsd(entry.feeCents)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            isPayout ? 'text-white' : 'text-[#22C55E]'
                          }`}
                        >
                          {isPayout
                            ? formatUsd(entry.netCents)
                            : `+${formatUsd(entry.netCents)}`}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-medium whitespace-nowrap ${
                            entry.status === 'Paid Out'
                              ? 'text-[#E5A93C]'
                              : entry.status === 'Processing'
                                ? 'text-[#D97706]'
                                : 'text-[#22C55E]'
                          }`}
                        >
                          {entry.status}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};
