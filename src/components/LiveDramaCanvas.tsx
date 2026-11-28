import React, { useEffect, useRef } from 'react';
import type { AtmospherePreset } from '../lib/liveAnimation';

interface LiveDramaCanvasProps {
  preset: AtmospherePreset;
  isPlaying: boolean;
  unlocked: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

function createParticles(preset: AtmospherePreset, width: number, height: number): Particle[] {
  const count = preset === 'rain-bokeh' ? 42 : preset === 'amber-embers' ? 28 : 30;
  const items: Particle[] = [];
  for (let i = 0; i < count; i++) {
    if (preset === 'rain-bokeh') {
      const isBokeh = i < 12;
      items.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: isBokeh ? (Math.random() - 0.5) * 0.25 : -0.8 - Math.random() * 0.6,
        vy: isBokeh ? -0.15 - Math.random() * 0.2 : 5.5 + Math.random() * 4.5,
        size: isBokeh ? 10 + Math.random() * 24 : 12 + Math.random() * 18,
        alpha: isBokeh ? 0.08 + Math.random() * 0.14 : 0.14 + Math.random() * 0.18,
        phase: Math.random() * Math.PI * 2,
      });
    } else if (preset === 'amber-embers') {
      items.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.35,
        vy: -0.45 - Math.random() * 0.75,
        size: 1.5 + Math.random() * 3.0,
        alpha: 0.2 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
      });
    } else {
      items.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.25,
        vy: -0.25 - Math.random() * 0.35,
        size: 1.2 + Math.random() * 2.5,
        alpha: 0.15 + Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }
  return items;
}

export const LiveDramaCanvas: React.FC<LiveDramaCanvasProps> = ({
  preset,
  isPlaying,
  unlocked,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playingRef = useRef(isPlaying && unlocked);
  playingRef.current = isPlaying && unlocked;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const width = 390;
    const height = 693;
    canvas.width = width;
    canvas.height = height;

    const particles = createParticles(preset, width, height);
    let animId = 0;
    let time = 0;

    const renderFrame = (advance: boolean) => {
      ctx.clearRect(0, 0, width, height);
      if (advance) {
        time += 0.025;
      }

      if (preset === 'architectural-rays') {
        const sweep = Math.sin(time * 0.6) * 28;
        const grad = ctx.createLinearGradient(60 + sweep, 0, 290 + sweep, height * 0.8);
        grad.addColorStop(0, 'rgba(255, 240, 210, 0.14)');
        grad.addColorStop(0.5, 'rgba(255, 225, 175, 0.05)');
        grad.addColorStop(1, 'rgba(255, 225, 175, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(40 + sweep, 0);
        ctx.lineTo(190 + sweep, 0);
        ctx.lineTo(350 + sweep, height);
        ctx.lineTo(130 + sweep, height);
        ctx.closePath();
        ctx.fill();
      } else if (preset === 'stage-spotlight') {
        const sway = Math.sin(time * 0.7) * 24;
        const grad = ctx.createRadialGradient(
          width / 2 + sway,
          40,
          10,
          width / 2 + sway * 0.4,
          height * 0.55,
          260,
        );
        grad.addColorStop(0, 'rgba(229, 169, 60, 0.22)');
        grad.addColorStop(0.5, 'rgba(229, 169, 60, 0.06)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      } else if (preset === 'amber-embers') {
        const pulse = 0.12 + Math.sin(time * 1.4) * 0.04;
        const grad = ctx.createRadialGradient(width * 0.3, height * 0.25, 10, width * 0.3, height * 0.3, 240);
        grad.addColorStop(0, `rgba(229, 169, 60, ${pulse})`);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      } else {
        // Subtle anamorphic light sweep across rain-bokeh glass
        const sweepX = ((time * 32) % (width + 240)) - 120;
        const sweepGrad = ctx.createLinearGradient(sweepX - 60, 0, sweepX + 60, height * 0.65);
        sweepGrad.addColorStop(0, 'rgba(229, 169, 60, 0)');
        sweepGrad.addColorStop(0.5, 'rgba(229, 169, 60, 0.07)');
        sweepGrad.addColorStop(1, 'rgba(229, 169, 60, 0)');
        ctx.fillStyle = sweepGrad;
        ctx.fillRect(0, 0, width, height);
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (advance) {
          p.x += p.vx + Math.sin(time + p.phase) * 0.15;
          p.y += p.vy;
          if (p.y > height + 30) p.y = -30;
          if (p.y < -30) p.y = height + 30;
          if (p.x > width + 30) p.x = -30;
          if (p.x < -30) p.x = width + 30;
        }

        if (preset === 'rain-bokeh') {
          if (i < 12) {
            const pulseAlpha = p.alpha * (0.75 + 0.25 * Math.sin(time * 1.5 + p.phase));
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fillStyle =
              i % 2 === 0
                ? `rgba(229, 169, 60, ${pulseAlpha})`
                : `rgba(147, 197, 253, ${pulseAlpha * 0.7})`;
            ctx.fill();
          } else {
            ctx.strokeStyle = `rgba(226, 232, 240, ${p.alpha})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - 2.5, p.y + p.size);
            ctx.stroke();
          }
        } else if (preset === 'amber-embers') {
          const glow = p.alpha * (0.7 + 0.3 * Math.sin(time * 2 + p.phase));
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(245, 185, 72, ${glow})`;
          ctx.fill();
        } else {
          const glow = p.alpha * (0.65 + 0.35 * Math.sin(time * 1.8 + p.phase));
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 244, 224, ${glow})`;
          ctx.fill();
        }
      }
    };

    renderFrame(false);
    if (prefersReduced) {
      return;
    }

    const tick = () => {
      renderFrame(playingRef.current);
      animId = window.requestAnimationFrame(tick);
    };
    animId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(animId);
    };
  }, [preset]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="live-drama-canvas"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
};
