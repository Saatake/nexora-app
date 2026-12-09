const MEDIA_PATH_REGEX = /^\/api\/media\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getApiOrigin(apiBaseUrl: string): string {
  const trimmed = apiBaseUrl.trim().replace(/\/+$/, '');
  if (!trimmed || trimmed.startsWith('/')) {
    return '';
  }

  return trimmed.replace(/\/api$/i, '');
}

export function resolveMediaUrl<T extends string | null | undefined>(value: T, apiBaseUrl: string): T {
  if (typeof value !== 'string') {
    return value;
  }

  const trimmed = value.trim();
  if (!MEDIA_PATH_REGEX.test(trimmed)) {
    return value;
  }

  const origin = getApiOrigin(apiBaseUrl);
  return (origin ? `${origin}${trimmed}` : trimmed) as T;
}

export function getMediaCrossOrigin(value: string | null | undefined): 'use-credentials' | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  if (MEDIA_PATH_REGEX.test(trimmed)) {
    return 'use-credentials';
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      if (MEDIA_PATH_REGEX.test(parsed.pathname)) {
        return 'use-credentials';
      }
    } catch {
      return undefined;
    }
  }

  return undefined;
}

function isNonPlainObject(value: object): boolean {
  if (value instanceof Date || value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
    return true;
  }
  if (typeof Blob !== 'undefined' && value instanceof Blob) {
    return true;
  }
  if (typeof FormData !== 'undefined' && value instanceof FormData) {
    return true;
  }
  const proto = Object.getPrototypeOf(value);
  return proto !== Object.prototype && proto !== null;
}

export function resolveApiMediaPayload<T>(payload: T, apiBaseUrl: string): T {
  if (payload === null || payload === undefined) {
    return payload;
  }

  if (typeof payload === 'string') {
    return resolveMediaUrl(payload, apiBaseUrl) as T;
  }

  if (typeof payload !== 'object') {
    return payload;
  }

  if (Array.isArray(payload)) {
    return payload.map((item) => resolveApiMediaPayload(item, apiBaseUrl)) as T;
  }

  if (isNonPlainObject(payload)) {
    return payload;
  }

  const record = payload as Record<string, unknown>;
  const resolved: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(record)) {
    resolved[key] = resolveApiMediaPayload(val, apiBaseUrl);
  }
  return resolved as T;
}
