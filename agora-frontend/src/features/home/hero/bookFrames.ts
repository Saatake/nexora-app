export const TOTAL_FRAMES = 94;

export type FrameStore = (ImageBitmap | null)[];

export const getFrameSrc = (index1Based: number) =>
  `/book-frames/frame-${String(index1Based).padStart(4, '0')}.jpg`;

/**
 * Largura em que cada quadro é mantido em memória (ImageBitmap já decodificado).
 * 94 quadros 1920x1080 ocupariam ~780 MB; 1280x720 usa ~350 MB e 960x540 ~200 MB.
 */
export const getBitmapWidth = (): number => {
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return memory <= 4 ? 960 : 1280;
};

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

/**
 * Baixa e decodifica os quadros fora do caminho de desenho.
 * Retorna uma função de cancelamento que também libera os bitmaps.
 */
export const loadBookFrames = (store: FrameStore, onFrameReady: (index: number) => void) => {
  const controller = new AbortController();
  const bitmapWidth = getBitmapWidth();
  const order = buildLoadOrder(TOTAL_FRAMES);
  let pointer = 0;

  const loadNext = async (): Promise<void> => {
    while (!controller.signal.aborted && pointer < order.length) {
      const index = order[pointer++] - 1;
      try {
        const response = await fetch(getFrameSrc(index + 1), { signal: controller.signal });
        if (!response.ok) continue;
        const blob = await response.blob();
        const bitmap = await createImageBitmap(blob, {
          resizeWidth: bitmapWidth,
          resizeHeight: Math.round((bitmapWidth * 9) / 16),
          resizeQuality: 'high',
        });
        if (controller.signal.aborted) {
          bitmap.close();
          return;
        }
        store[index] = bitmap;
        onFrameReady(index);
      } catch {
        // abortado ou falha de rede: segue para o próximo quadro
      }
    }
  };

  const concurrency = 6;
  for (let i = 0; i < concurrency; i++) void loadNext();

  return () => {
    controller.abort();
    for (let i = 0; i < store.length; i++) {
      store[i]?.close();
      store[i] = null;
    }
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
