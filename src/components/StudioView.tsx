import React, { useState } from 'react';
import { Mic, Play, Sparkles } from 'lucide-react';
import type { DramaSeries, DramaTrope } from '../types/drama';
import { formatUsd } from '../lib/monetization';

interface StudioViewProps {
  dramas: DramaSeries[];
  selectedSeriesId: string;
  onSelectSeries: (seriesId: string) => void;
  onDramaCreated: (series: DramaSeries) => void;
  onRefreshState: () => Promise<void>;
  onWatchSeries: (seriesId: string) => void;
}

const TROPES: DramaTrope[] = [
  'Secret Billionaire',
  'CEO Contract Marriage',
  'Heirloom Betrayal',
  'Second-Chance Rivalry',
  'Penthouse Thriller',
];

const PREMISE_STARTERS = [
  'A disinherited pastry chef discovers the Michelin critic trying to shut down her bakery is her estranged twin brother.',
  'An undercover cybersecurity auditor poses as a billionaire’s personal assistant to recover stolen biotech patents before midnight.',
  'A night-shift ER surgeon realizes the unconscious VIP trauma patient is the rival CEO who bought her hospital that morning.',
];

export const StudioView: React.FC<StudioViewProps> = ({
  dramas,
  selectedSeriesId,
  onSelectSeries,
  onDramaCreated,
  onRefreshState,
  onWatchSeries,
}) => {
  const [premise, setPremise] = useState('');
  const [trope, setTrope] = useState<DramaTrope>('Secret Billionaire');
  const [tone, setTone] = useState('High-stakes romantic suspense');
  const [episodePriceCents, setEpisodePriceCents] = useState(199);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [audioByEp, setAudioByEp] = useState<Record<string, string>>({});
  const [audioBusyEp, setAudioBusyEp] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);

  const activeSeries =
    dramas.find((d) => d.id === selectedSeriesId) ?? dramas[0];

  async function handleGenerateSubmit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (premise.trim().length < 10) {
      setErrorMsg(
        'Enter at least 10 characters describing your drama premise before generating.',
      );
      return;
    }

    setIsGenerating(true);
    try {
      const res = await fetch('/api/dramas/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          premise: premise.trim(),
          trope,
          tone: tone.trim(),
          episodePriceCents,
        }),
      });
      const data = (await res.json()) as {
        series?: DramaSeries;
        error?: string;
      };
      if (!res.ok || !data.series) {
        throw new Error(data.error || 'Failed to generate drama series.');
      }

      await onRefreshState();
      onDramaCreated(data.series);
      setPremise('');
      setSuccessMsg(
        `Created "${data.series.title}" with 4 vertical episodes ready to monetize.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Drama generation failed.',
      );
    } finally {
      setIsGenerating(false);
    }
  }

  async function handleSynthesizeEpisode(
    seriesId: string,
    episodeId: string,
  ): Promise<void> {
    setAudioBusyEp(episodeId);
    setAudioError(null);
    try {
      const res = await fetch(
        `/api/dramas/${seriesId}/episodes/${episodeId}/audio`,
        { method: 'POST' },
      );
      const data = (await res.json()) as {
        audioBase64?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Voiceover synthesis failed.');
      }
      setAudioByEp((prev) => ({
        ...prev,
        [episodeId]: `data:audio/wav;base64,${data.audioBase64}`,
      }));
    } catch (err) {
      setAudioError(
        err instanceof Error ? err.message : 'Voiceover synthesis failed.',
      );
    } finally {
      setAudioBusyEp(null);
    }
  }

  return (
    <section
      aria-label="AI Short Drama Studio"
      className="mx-auto grid max-w-[1440px] grid-cols-1 gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[430px_1fr] lg:px-8"
    >
      {/* Left: AI Script & Paywall Builder */}
      <div className="rounded-xl border border-white/[0.08] bg-[#101218] p-6">
        <h1 className="font-display text-xl font-bold text-white">
          AI Drama Generator
        </h1>
        <p className="mt-1 text-xs leading-relaxed text-[#9CA3AF]">
          Generate a 4-episode 9:16 short drama with Episode 1 as a free viral hook and Episodes 2–4 paywalled.
        </p>

        <form onSubmit={handleGenerateSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="drama-premise"
              className="block text-xs font-medium text-[#D1D5DB]"
            >
              Story Premise
            </label>
            <textarea
              id="drama-premise"
              rows={4}
              value={premise}
              onChange={(e) => setPremise(e.target.value)}
              placeholder="Describe the central betrayal, hidden identity, or cliffhanger twist..."
              className="mt-1.5 w-full rounded-lg border border-white/10 bg-[#090A0D] px-3.5 py-2.5 text-sm text-white placeholder-[#6B7280] focus:border-[#E5A93C] focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {PREMISE_STARTERS.map((starter, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPremise(starter)}
                  className="text-xs text-[#9CA3AF] underline decoration-white/20 underline-offset-4 hover:text-[#E5A93C]"
                >
                  Starter {idx + 1}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="drama-trope"
                className="block text-xs font-medium text-[#D1D5DB]"
              >
                Viral Trope
              </label>
              <select
                id="drama-trope"
                value={trope}
                onChange={(e) => setTrope(e.target.value as DramaTrope)}
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-white/10 bg-[#090A0D] px-3 py-2 text-sm text-white focus:border-[#E5A93C] focus:outline-none"
              >
                {TROPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="drama-price"
                className="block text-xs font-medium text-[#D1D5DB]"
              >
                Episode Paywall Price
              </label>
              <select
                id="drama-price"
                value={episodePriceCents}
                onChange={(e) => setEpisodePriceCents(Number(e.target.value))}
                className="mt-1.5 min-h-[40px] w-full rounded-lg border border-white/10 bg-[#090A0D] px-3 py-2 font-mono text-sm text-white tabular-nums focus:border-[#E5A93C] focus:outline-none"
              >
                <option value={99}>$0.99 / episode</option>
                <option value={149}>$1.49 / episode</option>
                <option value={199}>$1.99 / episode</option>
                <option value={249}>$2.49 / episode</option>
                <option value={299}>$2.99 / episode</option>
                <option value={499}>$4.99 / episode</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="drama-tone"
              className="block text-xs font-medium text-[#D1D5DB]"
            >
              Director Tone
            </label>
            <input
              id="drama-tone"
              type="text"
              value={tone}
              onChange={(e) => setTone(e.target.value)}
              className="mt-1.5 min-h-[40px] w-full rounded-lg border border-white/10 bg-[#090A0D] px-3.5 py-2 text-sm text-white focus:border-[#E5A93C] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={isGenerating}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#E5A93C] px-4 py-2.5 text-sm font-semibold text-[#090A0D] transition-colors hover:bg-[#EEB955] disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>
              {isGenerating ? 'Writing 4-Episode Script...' : 'Generate Viral Drama'}
            </span>
          </button>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-lg border border-[#E11D48]/40 bg-[#E11D48]/10 px-3.5 py-2.5 text-xs text-[#FDA4AF]"
            >
              {errorMsg}
            </p>
          )}

          {successMsg && (
            <p
              role="status"
              className="rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 px-3.5 py-2.5 text-xs text-[#86EFAC]"
            >
              {successMsg}
            </p>
          )}
        </form>
      </div>

      {/* Right: Script & Dual-Speaker Voiceover Inspector */}
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-3">
            <label htmlFor="studio-series-select" className="text-xs text-[#9CA3AF]">
              Active Series
            </label>
            <select
              id="studio-series-select"
              value={activeSeries?.id ?? ''}
              onChange={(e) => onSelectSeries(e.target.value)}
              className="min-h-[40px] rounded-lg border border-white/10 bg-[#101218] px-3 py-1.5 text-sm font-medium text-white focus:border-[#E5A93C] focus:outline-none"
            >
              {dramas.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          </div>

          {activeSeries && (
            <button
              type="button"
              onClick={() => onWatchSeries(activeSeries.id)}
              className="flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/[0.09]"
            >
              <Play className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
              <span>Watch in Vertical Feed</span>
            </button>
          )}
        </div>

        {audioError && (
          <p
            role="alert"
            className="rounded-lg border border-[#E11D48]/40 bg-[#E11D48]/10 px-3.5 py-2.5 text-xs text-[#FDA4AF]"
          >
            {audioError}
          </p>
        )}

        {activeSeries && (
          <div className="space-y-6">
            <div>
              <p className="text-xs text-[#9CA3AF]">
                {activeSeries.trope} · Leads: {activeSeries.leadOneName} ({activeSeries.leadOneVoice}) &amp;{' '}
                {activeSeries.leadTwoName} ({activeSeries.leadTwoVoice}) · Paywall{' '}
                {formatUsd(activeSeries.episodePriceCents)}
              </p>
              <h2 className="font-display mt-1 text-2xl font-bold text-white">
                {activeSeries.title}
              </h2>
              <p className="mt-1.5 text-sm text-[#D1D5DB]">
                {activeSeries.logline}
              </p>
            </div>

            <div className="divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] bg-[#101218]">
              {activeSeries.episodes.map((ep) => {
                const isSynthesizing = audioBusyEp === ep.id;
                const audioSrc = audioByEp[ep.id];
                return (
                  <div key={ep.id} className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs text-[#9CA3AF]">
                          Episode {ep.episodeNumber} ·{' '}
                          {ep.episodeNumber <= activeSeries.freeEpisodesCount
                            ? 'Free Viral Hook'
                            : `Paywalled (${formatUsd(activeSeries.episodePriceCents)})`}
                        </p>
                        <h3 className="font-display mt-0.5 text-base font-semibold text-white">
                          {ep.title}
                        </h3>
                      </div>

                      <button
                        type="button"
                        disabled={isSynthesizing}
                        onClick={() =>
                          handleSynthesizeEpisode(activeSeries.id, ep.id)
                        }
                        className="flex min-h-[40px] items-center gap-2 rounded-lg border border-white/15 bg-[#171A23] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:border-[#E5A93C]/60 hover:text-[#E5A93C] disabled:opacity-50"
                      >
                        <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {isSynthesizing
                            ? 'Synthesizing Audio...'
                            : ep.hasAudioGenerated || audioSrc
                              ? 'Load AI Voiceover'
                              : 'Synthesize AI Voiceover'}
                        </span>
                      </button>
                    </div>

                    <p className="mt-2 text-xs text-[#D1D5DB]">
                      <span className="font-medium text-[#E5A93C]">3s Hook:</span>{' '}
                      {ep.hookLine}
                    </p>

                    <div className="mt-3 space-y-2 border-t border-white/[0.06] pt-3">
                      {ep.lines.map((ln) => (
                        <div key={ln.id} className="text-xs leading-relaxed">
                          <span className="font-semibold text-white">
                            {ln.speaker}:
                          </span>{' '}
                          <span className="text-[#D1D5DB]">{ln.line}</span>{' '}
                          <span className="text-[#6B7280]">({ln.cameraCue})</span>
                        </div>
                      ))}
                    </div>

                    <p className="mt-3 text-xs text-[#9CA3AF]">
                      <span className="font-medium text-white">Cliffhanger:</span>{' '}
                      {ep.cliffhanger}
                    </p>

                    {audioSrc && (
                      <div className="mt-3">
                        <audio controls src={audioSrc} className="h-9 w-full" />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
