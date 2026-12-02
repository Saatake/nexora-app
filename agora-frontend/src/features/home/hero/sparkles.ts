import { clamp } from './math';

type SparkleParticle = {
  x: number;
  y: number;
  size: number;
  speedY: number;
  driftX: number;
  phase: number;
  warm: boolean;
};

export const createParticles = (count: number): SparkleParticle[] =>
  Array.from({ length: count }, (_, i) => ({
    x: 0.34 + ((i * 37) % 100) * 0.0042,
    y: 0.22 + ((i * 53) % 100) * 0.0055,
    size: 1.4 + (i % 4) * 0.85,
    speedY: 0.018 + (i % 5) * 0.006,
    driftX: 0.008 + (i % 3) * 0.005,
    phase: i * 1.37,
    warm: i % 3 !== 0,
  }));

const createSprite = (warm: boolean): HTMLCanvasElement => {
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  if (g) {
    const r = size / 2;
    const grad = g.createRadialGradient(r, r, 0, r, r, r);
    if (warm) {
      grad.addColorStop(0, 'rgba(255, 244, 204, 1)');
      grad.addColorStop(0.45, 'rgba(251, 211, 125, 0.55)');
      grad.addColorStop(1, 'rgba(251, 211, 125, 0)');
    } else {
      grad.addColorStop(0, 'rgba(209, 250, 229, 0.9)');
      grad.addColorStop(0.45, 'rgba(74, 222, 128, 0.45)');
      grad.addColorStop(1, 'rgba(74, 222, 128, 0)');
    }
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  }
  return canvas;
};

let warmSprite: HTMLCanvasElement | null = null;
let greenSprite: HTMLCanvasElement | null = null;

/** Desenha os brilhos num canvas próprio, transparente, sobre o canvas do livro. */
export const drawSparkles = (
  ctx: CanvasRenderingContext2D,
  particles: SparkleParticle[],
  timeSec: number,
  intensity: number,
  width: number,
  height: number
) => {
  ctx.clearRect(0, 0, width, height);
  if (intensity <= 0.01) return;

  warmSprite ??= createSprite(true);
  greenSprite ??= createSprite(false);

  ctx.globalCompositeOperation = 'lighter';
  for (const p of particles) {
    const progressY = (p.y - timeSec * p.speedY) % 0.62;
    const normY = progressY < 0 ? progressY + 0.62 + 0.16 : progressY + 0.16;
    const normX = p.x + Math.sin(timeSec * 0.9 + p.phase) * p.driftX;

    const edgeFade = Math.sin(clamp((normY - 0.16) / 0.62, 0, 1) * Math.PI);
    const twinkle = 0.55 + 0.45 * Math.sin(timeSec * 2.4 + p.phase);
    const alpha = intensity * edgeFade * twinkle * 0.78;
    if (alpha <= 0.02) continue;

    const radius = p.size * (width / 1000) * 3.2 * 2;
    ctx.globalAlpha = alpha;
    ctx.drawImage(
      p.warm ? warmSprite : greenSprite,
      normX * width - radius,
      normY * height - radius,
      radius * 2,
      radius * 2
    );
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
};
