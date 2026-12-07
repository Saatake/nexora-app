export const TOTAL_FRAMES = 300;

export type FrameStore = (ImageBitmap | null)[];

// Diferença média de pixels entre cada quadro e o seguinte (0-255), medida no vídeo
// (render 3D, 300 quadros). O scroll é distribuído conforme esse movimento real,
// misturado a uma parcela fixa para os trechos lentos não sumirem.
const FRAME_MOTION = [
  0.19, 0.18, 0.18, 0.17, 0.16, 0.15, 0.15, 0.14, 0.14, 0.13, 0.12, 0.12, 0.11, 0.10,
  0.10, 0.10, 0.10, 0.11, 0.11, 0.12, 0.12, 0.13, 0.14, 0.14, 0.15, 0.16, 0.17, 0.18,
  0.19, 0.20, 0.21, 0.22, 0.23, 0.24, 0.25, 0.26, 0.27, 0.28, 0.29, 0.29, 0.29, 0.29,
  0.32, 0.35, 0.38, 0.40, 0.44, 0.49, 0.54, 0.61, 0.67, 0.72, 0.78, 0.83, 0.87, 0.92,
  0.96, 1.00, 1.03, 1.05, 1.06, 1.07, 1.06, 1.04, 1.01, 0.97, 0.95, 0.94, 0.92, 0.92,
  0.93, 0.96, 0.98, 1.02, 1.08, 1.13, 1.18, 1.23, 1.28, 1.34, 1.39, 1.42, 1.46, 1.49,
  1.50, 1.53, 1.54, 1.53, 1.53, 1.50, 1.46, 1.38, 1.70, 1.77, 2.02, 1.56, 1.97, 2.03,
  2.19, 2.49, 1.98, 2.17, 2.05, 2.11, 2.27, 2.77, 2.46, 2.40, 2.86, 2.20, 2.36, 2.68,
  3.10, 3.52, 2.31, 2.45, 3.65, 2.85, 2.92, 2.69, 2.49, 3.22, 2.93, 2.89, 2.15, 2.66,
  3.62, 3.76, 3.28, 2.41, 2.27, 1.92, 3.59, 2.08, 4.05, 2.29, 3.41, 4.60, 2.58, 3.40,
  2.81, 3.24, 3.41, 3.49, 3.67, 4.56, 4.41, 4.23, 3.39, 2.72, 2.63, 2.73, 1.96, 1.89,
  1.12, 2.37, 3.45, 2.07, 1.95, 1.95, 1.75, 3.93, 1.61, 2.74, 3.40, 2.60, 1.79, 2.91,
  3.45, 3.06, 1.77, 2.23, 3.34, 3.09, 2.78, 1.93, 2.89, 3.39, 2.07, 1.84, 3.29, 1.55,
  2.63, 2.58, 2.32, 1.58, 2.91, 3.08, 2.31, 2.30, 3.01, 2.15, 1.25, 2.50, 2.48, 2.75,
  2.77, 1.27, 1.32, 1.79, 2.96, 1.63, 1.41, 1.44, 2.00, 2.01, 1.60, 1.95, 2.29, 1.92,
  1.97, 1.51, 1.36, 1.20, 1.09, 1.29, 1.17, 1.34, 1.13, 1.07, 1.20, 0.91, 0.95, 1.00,
  0.91, 0.91, 0.88, 0.85, 0.84, 0.84, 0.83, 0.81, 0.78, 0.79, 0.81, 0.81, 0.81, 0.81,
  0.81, 0.81, 0.81, 0.80, 0.78, 0.75, 0.71, 0.66, 0.63, 0.60, 0.56, 0.52, 0.50, 0.50,
  0.48, 0.47, 0.45, 0.45, 0.44, 0.43, 0.41, 0.39, 0.37, 0.33, 0.29, 0.25, 0.23, 0.27,
  0.30, 0.32, 0.33, 0.33, 0.34, 0.35, 0.35, 0.37, 0.39, 0.41, 0.42, 0.43, 0.44, 0.44,
  0.43, 0.43, 0.43, 0.44, 0.45, 0.45, 0.45, 0.45, 0.45, 0.44, 0.43, 0.43, 0.43, 0.43,
  0.43, 0.43, 0.42, 0.40, 0.39,
];
const UNIFORM_SHARE = 0.3;

/** Progresso acumulado (0-1) no início de cada quadro. */
const FRAME_PROGRESS: number[] = (() => {
  const mean = FRAME_MOTION.reduce((a, b) => a + b, 0) / FRAME_MOTION.length;
  const weights = FRAME_MOTION.map((m) => UNIFORM_SHARE * mean + (1 - UNIFORM_SHARE) * m);
  const total = weights.reduce((a, b) => a + b, 0);
  const out = [0];
  for (const w of weights) out.push(out[out.length - 1] + w / total);
  out[out.length - 1] = 1;
  return out;
})();

/** Converte o progresso do scroll (0-1) em índice de quadro fracionário. */
export const progressToFrame = (p: number): number => {
  if (p <= 0) return 0;
  if (p >= 1) return FRAME_PROGRESS.length - 1;
  let lo = 0;
  let hi = FRAME_PROGRESS.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (FRAME_PROGRESS[mid] <= p) lo = mid;
    else hi = mid;
  }
  return lo + (p - FRAME_PROGRESS[lo]) / (FRAME_PROGRESS[hi] - FRAME_PROGRESS[lo]);
};

/** Quadros já em 1280x720 (webp): decodificam sem redimensionar e pesam ~13 KB cada. */
export const getFrameSrc = (index1Based: number) =>
  `/book-frames/frame-${String(index1Based).padStart(4, '0')}.webp`;

/** Ordem grossa -> fina: o scroll rápido sempre encontra um quadro próximo já pronto. */
export const buildLoadOrder = (total: number): number[] => {
  const order: number[] = [];
  const seen = new Set<number>();
  for (const step of [16, 8, 4, 2, 1]) {
    for (let i = 1; i <= total; i += step) {
      if (!seen.has(i)) {
        seen.add(i);
        order.push(i);
      }
    }
  }
  if (!seen.has(total)) order.push(total);
  return order;
};

// Cada quadro decodificado ocupa ~3,7 MB (1280x720 RGBA). Manter os 300 ao mesmo tempo
// custaria ~1,1 GB e trava máquinas com vídeo integrado. Agora ficam decodificados só
// os quadros-chave (1 a cada KEYFRAME_STEP) e uma janela em volta da posição atual;
// o resto fica como arquivo comprimido em memória (~4 MB no total).
const KEYFRAME_STEP = 16;
const DECODE_CONCURRENCY = 2;
const FETCH_CONCURRENCY = 4;

const getWindowRadius = (): number => {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return memory <= 4 ? 8 : 14;
};

const isKeyframe = (index: number) => index % KEYFRAME_STEP === 0 || index === TOTAL_FRAMES - 1;

export type BookFrames = {
  store: FrameStore;
  /** Informa onde o livro está; decodifica a vizinhança e libera quadros distantes. */
  focus: (index: number) => void;
  dispose: () => void;
};

export const createBookFrames = (onFrameReady: (index: number) => void): BookFrames => {
  const store: FrameStore = new Array(TOTAL_FRAMES).fill(null);
  const blobs: (Blob | null)[] = new Array(TOTAL_FRAMES).fill(null);
  const decoding = new Set<number>();
  const queue: number[] = [];
  const controller = new AbortController();
  const radius = getWindowRadius();
  let center = 0;
  let disposed = false;

  const wanted = (index: number) => isKeyframe(index) || Math.abs(index - center) <= radius;

  const pump = () => {
    while (!disposed && decoding.size < DECODE_CONCURRENCY && queue.length > 0) {
      // Decodifica primeiro o que está mais perto da posição atual.
      queue.sort((a, b) => Math.abs(a - center) - Math.abs(b - center));
      const index = queue.shift()!;
      const blob = blobs[index];
      if (!blob || store[index] || decoding.has(index) || !wanted(index)) continue;
      decoding.add(index);
      createImageBitmap(blob)
        .then((bitmap) => {
          decoding.delete(index);
          if (disposed || !wanted(index)) {
            bitmap.close();
          } else {
            store[index] = bitmap;
            onFrameReady(index);
          }
          pump();
        })
        .catch(() => {
          decoding.delete(index);
          pump();
        });
    }
  };

  const request = (index: number) => {
    if (blobs[index] && !store[index] && !decoding.has(index) && !queue.includes(index)) {
      queue.push(index);
    }
  };

  const focus = (index: number) => {
    const next = Math.max(0, Math.min(TOTAL_FRAMES - 1, index));
    if (next === center) return;
    center = next;
    for (let i = 0; i < TOTAL_FRAMES; i++) {
      const bitmap = store[i];
      if (bitmap && !wanted(i)) {
        bitmap.close();
        store[i] = null;
      }
    }
    for (let i = queue.length - 1; i >= 0; i--) {
      if (!wanted(queue[i])) queue.splice(i, 1);
    }
    for (let d = 0; d <= radius; d++) {
      if (center - d >= 0) request(center - d);
      if (d > 0 && center + d < TOTAL_FRAMES) request(center + d);
    }
    pump();
  };

  const order = buildLoadOrder(TOTAL_FRAMES);
  let pointer = 0;
  const fetchNext = async (): Promise<void> => {
    while (!controller.signal.aborted && pointer < order.length) {
      const index = order[pointer++] - 1;
      try {
        const response = await fetch(getFrameSrc(index + 1), { signal: controller.signal });
        if (!response.ok) continue;
        blobs[index] = await response.blob();
        if (wanted(index)) {
          request(index);
          pump();
        }
      } catch {
        // abortado ou falha de rede: segue para o próximo quadro
      }
    }
  };
  for (let i = 0; i < FETCH_CONCURRENCY; i++) void fetchNext();

  return {
    store,
    focus,
    dispose: () => {
      disposed = true;
      controller.abort();
      queue.length = 0;
      for (let i = 0; i < store.length; i++) {
        store[i]?.close();
        store[i] = null;
      }
    },
  };
};

/** Quadro pronto mais próximo de `index` (evita "buracos" enquanto carrega). */
export const findNearestFrame = (store: FrameStore, index: number): ImageBitmap | null => {
  if (store[index]) return store[index];
  for (let d = 1; d < store.length; d++) {
    const before = store[index - d];
    if (before) return before;
    const after = store[index + d];
    if (after) return after;
  }
  return null;
};
