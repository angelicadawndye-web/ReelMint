import type { DramaEpisode, DramaTrope } from '../types/drama.ts';

export type AtmospherePreset =
  | 'rain-bokeh'
  | 'architectural-rays'
  | 'amber-embers'
  | 'stage-spotlight';

export type CameraMotionType =
  | 'push-in'
  | 'pan-left'
  | 'pan-right'
  | 'pull-out';

export interface CameraKeyframe {
  motion: CameraMotionType;
  startScale: number;
  endScale: number;
  startXPercent: number;
  endXPercent: number;
  startYPercent: number;
  endYPercent: number;
}

export function getAtmosphereForTrope(trope: DramaTrope): AtmospherePreset {
  switch (trope) {
    case 'Secret Billionaire':
    case 'Penthouse Thriller':
      return 'rain-bokeh';
    case 'CEO Contract Marriage':
      return 'architectural-rays';
    case 'Heirloom Betrayal':
      return 'amber-embers';
    case 'Second-Chance Rivalry':
      return 'stage-spotlight';
    default:
      return 'rain-bokeh';
  }
}

export function getCameraKeyframe(
  cameraCue: string,
  beatIndex: number,
): CameraKeyframe {
  const cue = cameraCue.toLowerCase();

  if (cue.includes('push') || cue.includes('close-up') || cue.includes('macro')) {
    return {
      motion: 'push-in',
      startScale: 1.02,
      endScale: 1.15,
      startXPercent: 0,
      endXPercent: beatIndex % 2 === 0 ? -1.2 : 1.2,
      startYPercent: 0,
      endYPercent: -1.5,
    };
  }

  if (cue.includes('pan') || cue.includes('tracking') || cue.includes('sweep')) {
    const goRight = beatIndex % 2 === 0;
    return {
      motion: goRight ? 'pan-right' : 'pan-left',
      startScale: 1.1,
      endScale: 1.12,
      startXPercent: goRight ? -2.5 : 2.5,
      endXPercent: goRight ? 2.5 : -2.5,
      startYPercent: 0.5,
      endYPercent: -0.5,
    };
  }

  if (cue.includes('widen') || cue.includes('overhead') || cue.includes('low-angle')) {
    return {
      motion: 'pull-out',
      startScale: 1.14,
      endScale: 1.03,
      startXPercent: 0,
      endXPercent: 0,
      startYPercent: -1.2,
      endYPercent: 0.6,
    };
  }

  const cycle = beatIndex % 3;
  if (cycle === 0) {
    return {
      motion: 'push-in',
      startScale: 1.02,
      endScale: 1.13,
      startXPercent: -0.8,
      endXPercent: 0.8,
      startYPercent: 0,
      endYPercent: -1.0,
    };
  }
  if (cycle === 1) {
    return {
      motion: 'pan-left',
      startScale: 1.1,
      endScale: 1.13,
      startXPercent: 2.0,
      endXPercent: -2.0,
      startYPercent: -0.5,
      endYPercent: 0.5,
    };
  }
  return {
    motion: 'pull-out',
    startScale: 1.14,
    endScale: 1.04,
    startXPercent: -1.0,
    endXPercent: 1.0,
    startYPercent: -1.0,
    endYPercent: 0.5,
  };
}

export function interpolateCameraTransform(
  keyframe: CameraKeyframe,
  progress01: number,
): string {
  const t = Math.min(1, Math.max(0, progress01));
  const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

  const scale =
    keyframe.startScale + (keyframe.endScale - keyframe.startScale) * eased;
  const x =
    keyframe.startXPercent +
    (keyframe.endXPercent - keyframe.startXPercent) * eased;
  const y =
    keyframe.startYPercent +
    (keyframe.endYPercent - keyframe.startYPercent) * eased;

  return `translate3d(${x.toFixed(2)}%, ${y.toFixed(2)}%, 0) scale(${scale.toFixed(4)})`;
}

export function getRevealedWordCount(
  text: string,
  progress01: number,
): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 0;
  const clamped = Math.min(1, Math.max(0, progress01));
  // Complete reveal by 78% of the beat duration so the viewer finishes reading comfortably
  const scaled = Math.min(1, clamped / 0.78);
  return Math.max(1, Math.ceil(words.length * scaled));
}

export function getEpisodeTimecode(
  episode: DramaEpisode,
  currentLineIndex: number,
  lineProgress01: number,
): { elapsedSec: number; totalSec: number; formatted: string } {
  const totalSec = episode.lines.reduce(
    (sum, ln) => sum + Math.max(1, ln.durationSec),
    0,
  );
  let elapsed = 0;
  for (let i = 0; i < episode.lines.length; i++) {
    const dur = Math.max(1, episode.lines[i].durationSec);
    if (i < currentLineIndex) {
      elapsed += dur;
    } else if (i === currentLineIndex) {
      elapsed += dur * Math.min(1, Math.max(0, lineProgress01));
      break;
    }
  }
  const fmt = (sec: number): string => {
    const whole = Math.max(0, Math.floor(sec));
    const m = Math.floor(whole / 60);
    const s = whole % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };
  return {
    elapsedSec: elapsed,
    totalSec,
    formatted: `${fmt(elapsed)} / ${fmt(totalSec)}`,
  };
}
