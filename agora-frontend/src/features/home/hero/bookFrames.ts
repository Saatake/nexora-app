export const TOTAL_FRAMES = 94;

export type FrameStore = (ImageBitmap | null)[];

// Diferença média de pixels entre cada quadro e o seguinte (0-255), medida no vídeo
// original. A abertura do livro (quadros ~28-60) muda até 10x mais que o resto; com
// um mapeamento linear ela passava "aos pulos". Por isso o scroll é distribuído
// conforme o movimento real, misturado a uma parcela fixa para o final não sumir.
const FRAME_MOTION = [
  0.3, 0.2, 0.3, 0.6, 1.1, 1.3, 1.5, 2.1, 2.0, 2.2, 2.4, 2.6, 2.7, 2.8, 3.2, 3.3, 3.0, 2.8, 2.9,
  2.9, 3.0, 2.9, 3.1, 4.0, 4.1, 4.5, 4.7, 6.1, 8.7, 8.5, 9.0, 9.2, 8.5, 8.1, 7.7, 8.0, 7.8, 7.8,
  7.6, 8.4, 7.9, 7.9, 7.3, 7.0, 7.6, 7.4, 6.6, 6.8, 6.3, 6.2, 5.8, 5.7, 6.4, 6.3, 5.8, 6.3, 5.7,
  5.9, 5.4, 5.5, 5.4, 5.2, 4.8, 4.8, 4.3, 4.5, 4.0, 3.5, 3.2, 3.0, 2.9, 2.5, 2.1, 1.9, 1.7, 1.4,
  1.0, 0.8, 0.7, 0.9, 0.7, 0.7, 0.7, 0.7, 0.7, 0.7, 0.8, 1.0, 0.8, 0.8, 0.8, 0.8, 0.8,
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

/** Quadros já em 1280x720 (webp): decodificam sem redimensionar e pesam ~28 KB cada. */
export const getFrameSrc = (index1Based: number) =>
  `/book-frames/frame-${String(index1Based).padStart(4, '0')}.webp`;

/** Ordem grossa -> fina: o scroll rápido sempre encontra um quadro próximo já pronto. */
export const buildLoadOrder = (total: number): number[] => {
  const order: number[] = [];
  const seen = new Set<number>();
  for (const step of [8, 4, 2, 1]) {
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

// Cada quadro decodificado ocupa ~3,7 MB (1280x720 RGBA). Manter os 94 ao mesmo tempo
// custava ~350 MB e travava máquinas com vídeo integrado. Agora ficam decodificados só
// os quadros-chave (1 a cada KEYFRAME_STEP) e uma janela em volta da posição atual;
// o resto fica como arquivo comprimido em memória (~2,6 MB no total).
const KEYFRAME_STEP = 8;
const DECODE_CONCURRENCY = 2;
const FETCH_CONCURRENCY = 4;

const getWindowRadius = (): number => {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return memory <= 4 ? 5 : 9;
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
