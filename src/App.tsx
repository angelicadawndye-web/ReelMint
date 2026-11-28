import { useCallback, useEffect, useState } from 'react';
import type { DramaSeries, StudioStateResponse } from './types/drama';
import { TopNav, type WorkspaceTab } from './components/TopNav';
import { WatchFeedView } from './components/WatchFeedView';
import { StudioView } from './components/StudioView';
import { MonetizationView } from './components/MonetizationView';
import { StripePayoutsView } from './components/StripePayoutsView';

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('watch');
  const [state, setState] = useState<StudioStateResponse | null>(null);
  const [selectedSeriesId, setSelectedSeriesId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/studio/state');
      if (!res.ok) {
        throw new Error('Failed to load studio state from server.');
      }
      const data = (await res.json()) as StudioStateResponse;
      setState(data);
      setSelectedSeriesId((prev) =>
        prev && data.dramas.some((d) => d.id === prev)
          ? prev
          : (data.dramas[0]?.id ?? ''),
      );
      setLoadError(null);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to reach studio server.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchState();
  }, [fetchState]);

  async function handleUnlockEpisode(
    seriesId: string,
    episodeId: string,
  ): Promise<{ checkoutUrl?: string } | void> {
    const res = await fetch(
      `/api/dramas/${seriesId}/episodes/${episodeId}/unlock`,
      { method: 'POST' },
    );
    const data = (await res.json()) as {
      checkout?: { checkoutUrl?: string };
      state?: StudioStateResponse;
      error?: string;
    };
    if (!res.ok || !data.state) {
      throw new Error(data.error || 'Failed to unlock episode.');
    }
    setState(data.state);
    return data.checkout;
  }

  async function handleSendTip(
    seriesId: string,
    amountCents: number,
  ): Promise<void> {
    const res = await fetch(`/api/dramas/${seriesId}/tip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amountCents }),
    });
    const data = (await res.json()) as {
      state?: StudioStateResponse;
      error?: string;
    };
    if (!res.ok || !data.state) {
      throw new Error(data.error || 'Failed to process viewer tip.');
    }
    setState(data.state);
  }

  async function handleSimulateViral(seriesId: string): Promise<void> {
    const res = await fetch(`/api/dramas/${seriesId}/simulate-viral`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ viewsAdded: 10000 }),
    });
    const data = (await res.json()) as {
      state?: StudioStateResponse;
      error?: string;
    };
    if (!res.ok || !data.state) {
      throw new Error(data.error || 'Failed to simulate viral surge.');
    }
    setState(data.state);
  }

  async function handleUpdatePrice(
    seriesId: string,
    episodePriceCents: number,
  ): Promise<void> {
    const res = await fetch(`/api/dramas/${seriesId}/pricing`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ episodePriceCents }),
    });
    const data = (await res.json()) as {
      state?: StudioStateResponse;
      error?: string;
    };
    if (!res.ok || !data.state) {
      throw new Error(data.error || 'Failed to update pricing.');
    }
    setState(data.state);
  }

  function handleDramaCreated(series: DramaSeries): void {
    setSelectedSeriesId(series.id);
  }

  return (
    <div className="min-h-screen bg-[#090A0D] text-[#F4F5F7]">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onNewDrama={() => setActiveTab('studio')}
      />

      <main>
        {loading ? (
          <div className="mx-auto max-w-[1440px] px-6 py-16">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="h-64 animate-pulse rounded-xl bg-[#101218]" />
              <div className="h-96 animate-pulse rounded-xl bg-[#101218]" />
              <div className="h-64 animate-pulse rounded-xl bg-[#101218]" />
            </div>
          </div>
        ) : loadError || !state ? (
          <div className="mx-auto max-w-xl px-6 py-16 text-center">
            <p role="alert" className="text-sm text-[#FDA4AF]">
              {loadError || 'Unable to load studio workspace.'}
            </p>
            <button
              type="button"
              onClick={() => void fetchState()}
              className="mt-4 min-h-[40px] rounded-lg bg-[#E5A93C] px-4 py-2 text-xs font-semibold text-[#090A0D]"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'watch' && (
              <WatchFeedView
                dramas={state.dramas}
                selectedSeriesId={selectedSeriesId}
                availableBalanceCents={state.metrics.availableBalanceCents}
                onSelectSeries={setSelectedSeriesId}
                onUnlockEpisode={handleUnlockEpisode}
                onSendTip={handleSendTip}
                onSimulateViral={handleSimulateViral}
                onOpenPayouts={() => setActiveTab('payouts')}
              />
            )}

            {activeTab === 'studio' && (
              <StudioView
                dramas={state.dramas}
                selectedSeriesId={selectedSeriesId}
                onSelectSeries={setSelectedSeriesId}
                onDramaCreated={handleDramaCreated}
                onRefreshState={fetchState}
                onWatchSeries={(seriesId) => {
                  setSelectedSeriesId(seriesId);
                  setActiveTab('watch');
                }}
              />
            )}

            {activeTab === 'monetization' && (
              <MonetizationView
                dramas={state.dramas}
                metrics={state.metrics}
                onUpdatePrice={handleUpdatePrice}
                onSimulateViral={handleSimulateViral}
                onOpenSeries={(seriesId) => {
                  setSelectedSeriesId(seriesId);
                  setActiveTab('watch');
                }}
                onOpenPayouts={() => setActiveTab('payouts')}
              />
            )}

            {activeTab === 'payouts' && (
              <StripePayoutsView
                stripeAccount={state.stripeAccount}
                stripeConfigured={state.stripeConfigured}
                metrics={state.metrics}
                ledger={state.ledger}
                onRefreshState={fetchState}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
