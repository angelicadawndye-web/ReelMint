import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  Lock,
  Pause,
  Play,
  TrendingUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { DramaSeries } from '../types/drama';
import { formatCompactViews, formatUsd } from '../lib/monetization';
import {
  getAtmosphereForTrope,
  getCameraKeyframe,
  getEpisodeTimecode,
  getRevealedWordCount,
  interpolateCameraTransform,
} from '../lib/liveAnimation';
import { LiveDramaCanvas } from './LiveDramaCanvas';

interface WatchFeedViewProps {
  dramas: DramaSeries[];
  selectedSeriesId: string;
  availableBalanceCents: number;
  onSelectSeries: (seriesId: string) => void;
  onUnlockEpisode: (
    seriesId: string,
    episodeId: string,
  ) => Promise<{ checkoutUrl?: string } | void>;
  onSendTip: (seriesId: string, amountCents: number) => Promise<void>;
  onSimulateViral: (seriesId: string) => Promise<void>;
  onOpenPayouts: () => void;
}

function cleanCaptionText(raw: string): string {
  return raw.replace(/<\/?[a-z]+>/gi, '').replace(/\|/g, '').trim();
}

export const WatchFeedView: React.FC<WatchFeedViewProps> = ({
  dramas,
  selectedSeriesId,
  availableBalanceCents,
  onSelectSeries,
  onUnlockEpisode,
  onSendTip,
  onSimulateViral,
  onOpenPayouts,
}) => {
  const activeSeries =
    dramas.find((d) => d.id === selectedSeriesId) ?? dramas[0];

  const [episodeIndex, setEpisodeIndex] = useState(0);
  const [lineIndex, setLineIndex] = useState(0);
  const [beatProgress, setBeatProgress] = useState(0);
  const [cutFlash, setCutFlash] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkoutLink, setCheckoutLink] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState<Record<string, boolean>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const activeEpisode =
    activeSeries?.episodes[episodeIndex] ?? activeSeries?.episodes[0];
  const activeLine = activeEpisode?.lines[lineIndex] ?? activeEpisode?.lines[0];

  useEffect(() => {
    setEpisodeIndex(0);
    setLineIndex(0);
    setBeatProgress(0);
    setIsPlaying(true);
    setFeedbackMsg(null);
    setErrorMsg(null);
    setCheckoutLink(null);
    stopAudio();
  }, [activeSeries?.id]);

  useEffect(() => {
    setLineIndex(0);
    setBeatProgress(0);
    setIsPlaying(Boolean(activeEpisode?.unlocked));
    stopAudio();
  }, [activeEpisode?.id]);

  useEffect(() => {
    if (!isPlaying || !activeEpisode || !activeEpisode.unlocked) {
      return;
    }
    const durationMs = Math.max(1000, (activeLine?.durationSec ?? 4) * 1000);
    const startTime = performance.now() - beatProgress * durationMs;

    const interval = window.setInterval(() => {
      const elapsed = performance.now() - startTime;
      const nextProgress = Math.min(1, elapsed / durationMs);
      if (nextProgress >= 1) {
        setCutFlash(true);
        window.setTimeout(() => setCutFlash(false), 160);
        setBeatProgress(0);
        setLineIndex((prev) =>
          prev + 1 < activeEpisode.lines.length ? prev + 1 : 0,
        );
      } else {
        setBeatProgress(nextProgress);
      }
    }, 50);

    return () => window.clearInterval(interval);
  }, [isPlaying, lineIndex, activeEpisode, activeLine]);

  function stopAudio(): void {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setAudioPlaying(false);
  }

  async function handlePlayVoiceover(): Promise<void> {
    if (!activeSeries || !activeEpisode || !activeEpisode.unlocked) return;

    if (audioPlaying) {
      stopAudio();
      return;
    }

    setAudioLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/dramas/${activeSeries.id}/episodes/${activeEpisode.id}/audio`,
        { method: 'POST' },
      );
      const data = (await res.json()) as {
        audioBase64?: string;
        error?: string;
      };
      if (!res.ok || !data.audioBase64) {
        throw new Error(
          data.error || 'Could not load AI voiceover for this episode.',
        );
      }
      const audio = new Audio(`data:audio/wav;base64,${data.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => setAudioPlaying(false);
      audio.onerror = () => {
        setAudioPlaying(false);
        setErrorMsg('Audio playback failed in browser.');
      };
      await audio.play();
      setAudioPlaying(true);
      setIsPlaying(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Voiceover synthesis failed.',
      );
    } finally {
      setAudioLoading(false);
    }
  }

  async function handleUnlock(): Promise<void> {
    if (!activeSeries || !activeEpisode) return;
    setIsBusy(true);
    setErrorMsg(null);
    setCheckoutLink(null);
    try {
      const result = await onUnlockEpisode(activeSeries.id, activeEpisode.id);
      if (result && result.checkoutUrl) {
        setCheckoutLink(result.checkoutUrl);
      }
      setFeedbackMsg(
        `Unlocked Episode ${activeEpisode.episodeNumber}. Creator balance credited.`,
      );
      setIsPlaying(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to unlock episode.',
      );
    } finally {
      setIsBusy(false);
    }
  }

  async function handleTip(amountCents: number): Promise<void> {
    if (!activeSeries) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      await onSendTip(activeSeries.id, amountCents);
      setFeedbackMsg(
        `Viewer tip of ${formatUsd(amountCents)} received (+${formatUsd(Math.round(amountCents * 0.85))} creator net).`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Tip failed.');
    } finally {
      setIsBusy(false);
    }
  }

  async function handleViralBoost(): Promise<void> {
    if (!activeSeries) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      await onSimulateViral(activeSeries.id);
      setFeedbackMsg(
        'Viral surge (+10,000 views) settled: Ad RPM and organic episode unlocks added to your balance.',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to simulate viral surge.',
      );
    } finally {
      setIsBusy(false);
    }
  }

  if (!activeSeries || !activeEpisode) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-16 text-center">
        <p className="text-sm text-[#9CA3AF]">
          No drama series available yet. Open AI Studio to create your first short drama.
        </p>
      </div>
    );
  }

  return (
    <section
      aria-label="Vertical Short Drama Watch Feed"
      className="mx-auto grid max-w-[1440px] grid-cols-1 gap-8 px-4 py-6 sm:px-6 lg:grid-cols-[280px_minmax(340px,400px)_1fr] lg:px-8"
    >
      {/* Left: Series Switcher */}
      <aside aria-label="Series catalog" className="order-2 space-y-3 lg:order-1">
        <div className="flex items-center justify-between pb-1">
          <h2 className="font-display text-base font-semibold text-white">
            Series Feed
          </h2>
          <span className="text-xs text-[#9CA3AF] tabular-nums">
            {dramas.length} titles
          </span>
        </div>

        <div className="flex gap-2.5 overflow-x-auto pb-2 lg:grid lg:grid-cols-1 lg:overflow-visible lg:pb-0">
          {dramas.map((drama) => {
            const isSelected = drama.id === activeSeries.id;
            return (
              <button
                key={drama.id}
                type="button"
                onClick={() => onSelectSeries(drama.id)}
                className={`flex w-64 shrink-0 items-center gap-3.5 rounded-xl border p-2.5 text-left transition-colors duration-150 lg:w-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93C] ${
                  isSelected
                    ? 'border-[#E5A93C]/70 bg-[#151821]'
                    : 'border-white/[0.08] bg-[#101218] hover:border-white/20'
                }`}
              >
                <div className="h-16 w-11 shrink-0 overflow-hidden rounded-lg bg-[#1A1D26]">
                  {!imgFailed[drama.id] ? (
                    <img
                      src={drama.posterUrl}
                      alt={drama.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setImgFailed((prev) => ({ ...prev, [drama.id]: true }))
                      }
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#232735] to-[#111319]">
                      <Film className="h-4 w-4 text-[#9CA3AF]" aria-hidden="true" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">
                    {drama.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[#9CA3AF]">
                    {drama.trope} · {drama.episodes.length} eps
                  </p>
                  <p className="mt-1 font-mono text-xs text-[#E5A93C] tabular-nums">
                    {formatCompactViews(drama.views)} views ·{' '}
                    {formatUsd(drama.creatorNetCents)} net
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Center: 9:16 Vertical Short Drama Reel Player */}
      <div className="order-1 flex flex-col items-center lg:order-2">
        {(() => {
          const atmosphere = getAtmosphereForTrope(activeSeries.trope);
          const keyframe = getCameraKeyframe(
            activeLine?.cameraCue ?? '',
            lineIndex,
          );
          const cameraTransform = activeEpisode.unlocked
            ? interpolateCameraTransform(keyframe, beatProgress)
            : 'scale(1.06)';
          const timecode = getEpisodeTimecode(
            activeEpisode,
            lineIndex,
            beatProgress,
          );
          const cleanLine = activeLine ? cleanCaptionText(activeLine.line) : '';
          const captionWords = cleanLine.split(/\s+/).filter(Boolean);
          const revealedCount = isPlaying
            ? getRevealedWordCount(cleanLine, beatProgress)
            : captionWords.length;

          return (
            <div
              data-testid="vertical-reel-player"
              data-animating={isPlaying && activeEpisode.unlocked ? 'true' : 'false'}
              className="relative aspect-[9/16] w-full max-w-[390px] overflow-hidden rounded-2xl border border-white/[0.12] bg-[#111319]"
            >
              {!imgFailed[activeSeries.id] ? (
                <img
                  src={activeSeries.posterUrl}
                  alt={`${activeSeries.title} vertical scene`}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setImgFailed((prev) => ({ ...prev, [activeSeries.id]: true }))
                  }
                  style={{ transform: cameraTransform }}
                  className={`h-full w-full object-cover will-change-transform transition-opacity duration-200 ${
                    !activeEpisode.unlocked ? 'blur-sm brightness-50' : ''
                  }`}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#1E2230] to-[#0A0B0F]">
                  <Film className="h-12 w-12 text-[#4B5563]" aria-hidden="true" />
                </div>
              )}

              {/* Real-time trope-matched atmospheric motion canvas */}
              <LiveDramaCanvas
                preset={atmosphere}
                isPlaying={isPlaying}
                unlocked={activeEpisode.unlocked}
              />

              {/* Subtle cinema cut dissolve flash between dialogue beats */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 bg-black transition-opacity duration-150 ${
                  cutFlash ? 'opacity-45' : 'opacity-0'
                }`}
              />

              {/* Measured contrast scrim */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-black/40"
              />

              {/* Top Progress & Episode Header */}
              <div className="absolute inset-x-0 top-0 p-4">
                <div className="mb-3 flex gap-1.5">
                  {activeEpisode.lines.map((ln, idx) => {
                    const fillPct =
                      idx < lineIndex
                        ? 100
                        : idx === lineIndex
                          ? Math.round(beatProgress * 100)
                          : 0;
                    return (
                      <div
                        key={ln.id}
                        className="h-1 flex-1 overflow-hidden rounded-full bg-white/25"
                      >
                        <div
                          style={{ width: `${fillPct}%` }}
                          className={`h-full transition-[width] duration-75 ease-linear ${
                            idx < lineIndex ? 'bg-[#E5A93C]' : 'bg-white'
                          }`}
                        />
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-white/80">
                      {activeSeries.title} · Ep {activeEpisode.episodeNumber} of{' '}
                      {activeSeries.episodes.length}
                    </p>
                    <h1 className="font-display truncate text-base font-bold text-white">
                      {activeEpisode.title}
                    </h1>
                  </div>

                  {activeEpisode.unlocked && (
                    <button
                      type="button"
                      onClick={handlePlayVoiceover}
                      disabled={audioLoading}
                      aria-label={
                        audioPlaying ? 'Mute AI voiceover' : 'Play AI voiceover'
                      }
                      className="flex min-h-[40px] items-center gap-1.5 rounded-lg bg-black/65 px-3 py-2 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/85 focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
                    >
                      {audioPlaying ? (
                        <Volume2 className="h-4 w-4 text-[#E5A93C]" aria-hidden="true" />
                      ) : (
                        <VolumeX className="h-4 w-4 text-white/80" aria-hidden="true" />
                      )}
                      <span className="whitespace-nowrap">
                        {audioLoading
                          ? 'Synthesizing...'
                          : audioPlaying
                            ? 'Voice On'
                            : 'AI Voice'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {/* Unlocked Playback vs Paywall Gate */}
              {activeEpisode.unlocked ? (
                <div className="absolute inset-x-0 bottom-0 p-4">
                  {activeLine && (
                    <div className="mb-4 rounded-xl border border-white/10 bg-black/75 p-4 backdrop-blur-md">
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-xs text-[#D1D5DB]">
                        <span className="flex items-center gap-2 font-semibold text-[#E5A93C] whitespace-nowrap shrink-0">
                          {isPlaying && (
                            <span
                              aria-hidden="true"
                              className="inline-flex h-3 items-end gap-[2px]"
                            >
                              <span className="animate-speech-bar h-3 w-[2px] bg-[#E5A93C]" />
                              <span
                                className="animate-speech-bar h-3 w-[2px] bg-[#E5A93C]"
                                style={{ animationDelay: '0.18s' }}
                              />
                              <span
                                className="animate-speech-bar h-3 w-[2px] bg-[#E5A93C]"
                                style={{ animationDelay: '0.36s' }}
                              />
                            </span>
                          )}
                          <span>{activeLine.speaker}</span>
                        </span>
                        <span className="min-w-0 truncate text-[11px] text-white/60">
                          {activeLine.cameraCue}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed font-medium text-white">
                        “
                        {captionWords.map((word, wIdx) => (
                          <span
                            key={wIdx}
                            className={`transition-colors duration-150 ${
                              wIdx < revealedCount ? 'text-white' : 'text-white/35'
                            }`}
                          >
                            {word}
                            {wIdx < captionWords.length - 1 ? ' ' : ''}
                          </span>
                        ))}
                        ”
                      </p>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Previous dialogue beat"
                        onClick={() => {
                          setBeatProgress(0);
                          setLineIndex((prev) => Math.max(0, prev - 1));
                        }}
                        disabled={lineIndex === 0}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        aria-label={isPlaying ? 'Pause episode' : 'Play episode'}
                        onClick={() => setIsPlaying((prev) => !prev)}
                        className="flex min-h-[40px] items-center gap-2 rounded-lg bg-[#E5A93C] px-4 py-2 text-xs font-semibold text-[#090A0D] transition-colors hover:bg-[#EEB955]"
                      >
                        {isPlaying ? (
                          <>
                            <Pause className="h-4 w-4" aria-hidden="true" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-4 w-4" aria-hidden="true" />
                            <span>Play Scene</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        aria-label="Next dialogue beat"
                        onClick={() => {
                          setBeatProgress(0);
                          setLineIndex((prev) =>
                            Math.min(activeEpisode.lines.length - 1, prev + 1),
                          );
                        }}
                        disabled={lineIndex >= activeEpisode.lines.length - 1}
                        className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg bg-white/10 text-white transition-colors hover:bg-white/20 disabled:opacity-40"
                      >
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <span className="font-mono text-xs text-white/75 tabular-nums">
                      {timecode.formatted}
                    </span>
                  </div>
                </div>
              ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-end p-6 text-center">
              <div className="w-full rounded-xl border border-white/15 bg-[#0D0F14]/90 p-5 backdrop-blur-md">
                <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-[#E5A93C]/15 text-[#E5A93C]">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="font-display text-lg font-bold text-white">
                  Episode {activeEpisode.episodeNumber} Locked
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#D1D5DB]">
                  {activeEpisode.hookLine}
                </p>
                <p className="mt-2 text-[11px] text-[#9CA3AF]">
                  85% creator share ({formatUsd(Math.round(activeSeries.episodePriceCents * 0.85))}) goes straight to your cash-out balance.
                </p>

                <button
                  type="button"
                  onClick={handleUnlock}
                  disabled={isBusy}
                  className="mt-4 w-full min-h-[44px] rounded-lg bg-[#E5A93C] px-4 py-2.5 text-sm font-semibold text-[#090A0D] transition-colors hover:bg-[#EEB955] disabled:opacity-60"
                >
                  {isBusy
                    ? 'Unlocking...'
                    : `Unlock Episode · ${formatUsd(activeSeries.episodePriceCents)}`}
                </button>
              </div>
            </div>
          )}
            </div>
          );
        })()}
      </div>

      {/* Right: Episode Switcher & Monetization Actions */}
      <div className="order-3 space-y-6">
        <div className="border-b border-white/[0.08] pb-5">
          <p className="text-xs font-medium text-[#9CA3AF]">
            {activeSeries.trope} · {activeSeries.tone}
          </p>
          <h2 className="font-display mt-1 text-2xl font-bold text-white text-balance">
            {activeSeries.title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#D1D5DB]">
            {activeSeries.logline}
          </p>
        </div>

        {/* Episode Selector */}
        <div>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Episodes</h3>
            <span className="font-mono text-xs text-[#9CA3AF] tabular-nums">
              {formatUsd(activeSeries.episodePriceCents)} per paid episode
            </span>
          </div>

          <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#101218]">
            {activeSeries.episodes.map((ep, idx) => {
              const selected = idx === episodeIndex;
              return (
                <button
                  key={ep.id}
                  type="button"
                  onClick={() => setEpisodeIndex(idx)}
                  className={`flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors ${
                    selected ? 'bg-[#171A23]' : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">
                      Ep {ep.episodeNumber}. {ep.title}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#9CA3AF]">
                      {ep.cliffhanger}
                    </p>
                  </div>
                  <span
                    className={`font-mono text-xs whitespace-nowrap shrink-0 tabular-nums ${
                      ep.unlocked ? 'text-[#22C55E]' : 'text-[#E5A93C]'
                    }`}
                  >
                    {ep.episodeNumber <= activeSeries.freeEpisodesCount
                      ? 'Free Hook'
                      : ep.unlocked
                        ? 'Unlocked'
                        : formatUsd(activeSeries.episodePriceCents)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Viewer Monetization & Viral Earnings Panel */}
        <div className="rounded-xl border border-white/[0.08] bg-[#101218] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
            <div>
              <h3 className="text-sm font-semibold text-white">
                Earn & Test Viewer Revenue
              </h3>
              <p className="mt-0.5 text-xs text-[#9CA3AF]">
                Simulate viewer tips and viral traffic surges to fund your Stripe cash-out.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenPayouts}
              className="min-h-[40px] rounded-lg border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/[0.08]"
            >
              Balance:{' '}
              <span className="font-mono font-semibold text-[#E5A93C] tabular-nums">
                {formatUsd(availableBalanceCents)}
              </span>
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-medium text-[#9CA3AF]">
                Viewer Super-Tips (85% creator net)
              </p>
              <div className="flex flex-wrap gap-2">
                {[500, 1000, 2500].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    disabled={isBusy}
                    aria-label={`Send $${(amt / 100).toFixed(0)} fan tip`}
                    onClick={() => handleTip(amt)}
                    className="flex min-h-[40px] items-center justify-center rounded-lg border border-white/10 bg-[#171A23] px-3.5 py-2 font-mono text-xs font-medium text-white transition-colors hover:border-[#E5A93C]/60 hover:text-[#E5A93C] disabled:opacity-50"
                  >
                    ${(amt / 100).toFixed(0)} Tip
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-[#9CA3AF]">
                Ad RPM + Organic Unlocks
              </p>
              <button
                type="button"
                disabled={isBusy}
                onClick={handleViralBoost}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[#E5A93C]/40 bg-[#E5A93C]/10 px-4 py-2 text-xs font-semibold text-[#E5A93C] transition-colors hover:bg-[#E5A93C]/20 disabled:opacity-50"
              >
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
                <span>Simulate Viral Surge (+10K Views)</span>
              </button>
            </div>
          </div>

          {feedbackMsg && (
            <p
              role="status"
              className="mt-4 rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 px-3.5 py-2.5 text-xs text-[#86EFAC]"
            >
              {feedbackMsg}
            </p>
          )}

          {checkoutLink && (
            <p className="mt-2 text-xs text-[#D1D5DB]">
              Live Stripe Checkout created:{' '}
              <a
                href={checkoutLink}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-[#E5A93C] underline"
              >
                Open Stripe Checkout Session
              </a>
            </p>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="mt-4 rounded-lg border border-[#E11D48]/40 bg-[#E11D48]/10 px-3.5 py-2.5 text-xs text-[#FDA4AF]"
            >
              {errorMsg}
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
