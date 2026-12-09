export const MIN_PDF_ZOOM = 0.5;
export const MAX_PDF_ZOOM = 2.5;

export function clampZoom(value: number): number {
  if (!Number.isFinite(value)) {
    return 1;
  }
  const clamped = Math.min(MAX_PDF_ZOOM, Math.max(MIN_PDF_ZOOM, value));
  return Math.round(clamped * 100) / 100;
}

export function clampPage(page: number, totalPages: number): number {
  const safeTotal = Number.isFinite(totalPages) && totalPages >= 1 ? Math.floor(totalPages) : 1;
  if (!Number.isFinite(page)) {
    return 1;
  }
  return Math.min(safeTotal, Math.max(1, Math.floor(page)));
}

export function parseFilenameFromContentDisposition(header?: string | null): string | null {
  if (!header) {
    return null;
  }

  const utf8Match = header.match(/filename\*\s*=\s*(?:UTF-8'')?([^;\r\n]+)/i);
  if (utf8Match?.[1]) {
    const raw = utf8Match[1].trim().replace(/^["']|["']$/g, '');
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }

  const quotedMatch = header.match(/filename\s*=\s*"([^"]+)"/i);
  if (quotedMatch?.[1]) {
    return quotedMatch[1].trim();
  }

  const plainMatch = header.match(/filename\s*=\s*([^;\r\n]+)/i);
  if (plainMatch?.[1]) {
    return plainMatch[1].trim().replace(/^["']|["']$/g, '');
  }

  return null;
}

function cleanFilenameBase(input: string): string {
  return [...input]
    .filter((ch) => ch.charCodeAt(0) >= 32)
    .join('')
    .replace(/[<>:"/\\|?*]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '');
}

export function sanitizeDownloadFilename(candidate?: string | null, fallbackTitle?: string): string {
  const fromCandidate = cleanFilenameBase(candidate ?? '');
  const fromFallback = cleanFilenameBase(fallbackTitle ?? '');
  const chosen = fromCandidate || fromFallback || 'documento-agora';

  return /\.pdf$/i.test(chosen) ? chosen : `${chosen}.pdf`;
}

const DEFAULT_PDF_LOAD_ERROR = 'Não foi possível carregar este PDF agora. Tente novamente.';

export function extractPdfErrorMessage(data: unknown, fallback = DEFAULT_PDF_LOAD_ERROR): string {
  if (!data) {
    return fallback;
  }

  let parsed: unknown = data;

  if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
    try {
      const view =
        data instanceof ArrayBuffer
          ? new Uint8Array(data)
          : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      if (view.byteLength === 0) {
        return fallback;
      }
      const text = new TextDecoder('utf-8').decode(view).trim();
      if (!text) {
        return fallback;
      }
      parsed = JSON.parse(text);
    } catch {
      return fallback;
    }
  }

  if (typeof parsed === 'object' && parsed !== null && 'message' in parsed) {
    const msg = (parsed as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) {
      return msg.trim();
    }
  }

  return fallback;
}
