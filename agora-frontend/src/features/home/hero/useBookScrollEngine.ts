import { useEffect, useRef, useState, type RefObject } from 'react';
import { clamp } from './math';
import {
  TOTAL_FRAMES,
  createBookFrames,
  findNearestFrame,
  progressToFrame,
  type BookFrames,
} from './bookFrames';
import { createParticles, drawSparkles } from './sparkles';

export type HeroRefs = {
  track: RefObject<HTMLDivElement | null>;
  canvas: RefObject<HTMLCanvasElement | null>;
  sparkles: RefObject<HTMLCanvasElement | null>;
  intro: RefObject<HTMLDivElement | null>;
  leftScrim: RefObject<HTMLDivElement | null>;
  outro: RefObject<HTMLDivElement | null>;
  bottomBlend: RefObject<HTMLDivElement | null>;
  endVeil: RefObject<HTMLDivElement | null>;
  scrollHint: RefObject<HTMLDivElement | null>;
  progressBar: RefObject<HTMLDivElement | null>;
};

const MAX_CANVAS_WIDTH = 1600;
const SPARKLE_SCALE = 0.5;
const SPARKLE_INTERVAL_MS = 33;
// Taxa do amortecimento exponencial (maior = acompanha o scroll mais de perto).
const SMOOTHING_RATE = 9;
const EPSILON = 0.0002;

const drawCover = (
  ctx: CanvasRenderingContext2D,
  source: ImageBitmap,
  cw: number,
  ch: number,
  alpha: number
) => {
  const imgRatio = source.width / source.height;
  let dw = cw;
  let dh = ch;
  let dx = 0;
  let dy = 0;
  if (cw / ch > imgRatio) {
    dh = cw / imgRatio;
    dy = (ch - dh) / 2;
  } else {
    dw = ch * imgRatio;
    dx = (cw - dw) / 2;
  }
  ctx.globalAlpha = alpha;
  ctx.drawImage(source, dx, dy, dw, dh);
};

/**
 * Anima o livro guiado pelo scroll:
 * - quadros pré-decodificados (ImageBitmap) e mesclados entre si (sem "degraus");
 * - brilhos em canvas separado, sem redesenhar o quadro;
 * - posição da trilha em cache (sem layout forçado a cada evento de scroll);
 * - só roda requestAnimationFrame enquanto há movimento e o hero está visível.
 */
export const useBookScrollEngine = () => {
  const track = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sparkles = useRef<HTMLCanvasElement>(null);
  const intro = useRef<HTMLDivElement>(null);
  const leftScrim = useRef<HTMLDivElement>(null);
  const outro = useRef<HTMLDivElement>(null);
  const bottomBlend = useRef<HTMLDivElement>(null);
  const endVeil = useRef<HTMLDivElement>(null);
  const scrollHint = useRef<HTMLDivElement>(null);
  const progressBar = useRef<HTMLDivElement>(null);
  const [firstFrameReady, setFirstFrameReady] = useState(false);
  const particlesRef = useRef(createParticles(22));

  useEffect(() => {
    const refs: HeroRefs = {
      track, canvas, sparkles, intro, leftScrim, outro, bottomBlend, endVeil, scrollHint, progressBar,
    };
    let frames: BookFrames | null = null;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let target = 0;
    let smooth = 0;
    let lastTs = performance.now();
    let trackTop = 0;
    let trackHeight = 1;
    let viewportH = window.innerHeight;
    let visible = true;
    let lastSparkleMs = 0;
    let dirty = true;
    let cw = 0;
    let ch = 0;

    const mainCtx = refs.canvas.current?.getContext('2d', { alpha: false }) ?? null;
    const sparkleCtx = refs.sparkles.current?.getContext('2d') ?? null;
    if (mainCtx) {
      mainCtx.imageSmoothingEnabled = true;
      mainCtx.imageSmoothingQuality = 'high';
    }

    const measure = () => {
      const track = refs.track.current;
      const canvas = refs.canvas.current;
      const sparkles = refs.sparkles.current;
      if (!track || !canvas) return;

      viewportH = window.innerHeight;
      const rect = track.getBoundingClientRect();
      trackTop = rect.top + window.scrollY;
      trackHeight = rect.height;

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const scale = Math.min(1, MAX_CANVAS_WIDTH / (window.innerWidth * dpr));
      const w = Math.max(1, Math.floor(window.innerWidth * dpr * scale));
      const h = Math.max(1, Math.floor(viewportH * dpr * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        if (mainCtx) {
          mainCtx.imageSmoothingEnabled = true;
          mainCtx.imageSmoothingQuality = 'high';
        }
        dirty = true;
      }
      cw = w;
      ch = h;

      if (sparkles) {
        const sw = Math.max(1, Math.floor(w * SPARKLE_SCALE));
        const sh = Math.max(1, Math.floor(h * SPARKLE_SCALE));
        if (sparkles.width !== sw || sparkles.height !== sh) {
          sparkles.width = sw;
          sparkles.height = sh;
        }
      }
    };

    const applyLayers = (p: number) => {
      const intro = refs.intro.current;
      const introOpacity = clamp(1 - p / 0.25, 0, 1);
      if (intro) {
        intro.style.opacity = String(introOpacity);
        intro.style.transform = `translate3d(0, ${-p * 64}px, 0)`;
        intro.style.pointerEvents = introOpacity > 0.25 ? 'auto' : 'none';
      }
      if (refs.leftScrim.current) refs.leftScrim.current.style.opacity = String(introOpacity);
      if (refs.scrollHint.current) {
        refs.scrollHint.current.style.opacity = String(clamp(1 - p / 0.1, 0, 1));
      }

      const outro = refs.outro.current;
      if (outro) {
        const o = clamp((p - 0.76) / 0.16, 0, 1);
        outro.style.opacity = String(o);
        outro.style.transform = `translate3d(0, ${(1 - o) * 24}px, 0)`;
        outro.style.pointerEvents = o > 0.35 ? 'auto' : 'none';
      }
      if (refs.bottomBlend.current) {
        refs.bottomBlend.current.style.opacity = String(clamp((p - 0.55) / 0.42, 0, 1));
      }
      if (refs.endVeil.current) {
        refs.endVeil.current.style.opacity = String(clamp((p - 0.88) / 0.12, 0, 1) * 0.22);
      }
      if (refs.progressBar.current) {
        refs.progressBar.current.style.transform = `scaleX(${p})`;
        refs.progressBar.current.style.opacity = p > 0.01 && p < 0.96 ? '1' : '0';
      }
    };

    const drawBook = (p: number) => {
      if (!mainCtx) return;
      const exact = clamp(progressToFrame(p), 0, TOTAL_FRAMES - 1);
      const lower = Math.floor(exact);
      const upper = Math.min(TOTAL_FRAMES - 1, lower + 1);
      const mix = exact - lower;

      if (!frames) return;
      const store = frames.store;
      const base = findNearestFrame(store, lower);
      if (!base) return;
      drawCover(mainCtx, base, cw, ch, 1);

      // Mescla com o próximo quadro: elimina o "degrau" entre quadros.
      if (mix > 0.015 && store[upper] && store[upper] !== base) {
        drawCover(mainCtx, store[upper]!, cw, ch, mix);
      }
      mainCtx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      rafId = 0;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const diff = target - smooth;
      const moving = Math.abs(diff) >= EPSILON;
      if (moving) {
        smooth = reduceMotion ? target : smooth + diff * (1 - Math.exp(-SMOOTHING_RATE * dt));
      } else {
        smooth = target;
      }

      if (moving || dirty) {
        drawBook(smooth);
        applyLayers(smooth);
        dirty = false;
      }

      const sparkleIntensity = reduceMotion ? 0 : clamp((smooth - 0.66) / 0.22, 0, 1);
      const sparkleCanvas = refs.sparkles.current;
      if (sparkleCtx && sparkleCanvas && now - lastSparkleMs >= SPARKLE_INTERVAL_MS) {
        drawSparkles(
          sparkleCtx,
          particlesRef.current,
          now * 0.001,
          sparkleIntensity,
          sparkleCanvas.width,
          sparkleCanvas.height
        );
        lastSparkleMs = now;
      }

      if (visible && (moving || sparkleIntensity > 0.01)) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const schedule = () => {
      if (rafId === 0 && visible) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const readScroll = () => {
      const scrollable = Math.max(1, trackHeight - viewportH);
      target = clamp((window.scrollY - trackTop) / scrollable, 0, 1);
      visible =
        window.scrollY + viewportH > trackTop - 100 &&
        window.scrollY < trackTop + trackHeight + 100;
      // Decodifica em volta de onde o livro vai chegar, não de onde ele está.
      frames?.focus(Math.round(progressToFrame(target)));
      schedule();
    };

    const onResize = () => {
      measure();
      dirty = true;
      readScroll();
      schedule();
    };

    measure();
    readScroll();
    smooth = target;

    frames = createBookFrames(() => {
      setFirstFrameReady(true);
      dirty = true;
      schedule();
    });
    frames.focus(Math.round(progressToFrame(target)));

    window.addEventListener('scroll', readScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', readScroll);
      window.removeEventListener('resize', onResize);
      frames?.dispose();
      frames = null;
    };
  }, []);

  return {
    firstFrameReady,
    track, canvas, sparkles, intro, leftScrim, outro, bottomBlend, endVeil, scrollHint, progressBar,
  };
};
