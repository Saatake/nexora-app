import assert from 'node:assert/strict';
import { test } from 'node:test';

type MediaModule = typeof import('./media.ts');

async function loadMedia(): Promise<MediaModule> {
  return await import('./media.ts');
}

const SAMPLE_ID = '11111111-2222-3333-4444-555555555555';

test('resolveMediaUrl keeps /api/media/{id} relative when apiBaseUrl is /api', async () => {
  const { resolveMediaUrl } = await loadMedia();

  assert.equal(resolveMediaUrl(`/api/media/${SAMPLE_ID}`, '/api'), `/api/media/${SAMPLE_ID}`);
  assert.equal(resolveMediaUrl(`/api/media/${SAMPLE_ID}`, '/api/'), `/api/media/${SAMPLE_ID}`);
});

test('resolveMediaUrl prepends origin when apiBaseUrl is an absolute URL ending in /api', async () => {
  const { resolveMediaUrl } = await loadMedia();

  assert.equal(
    resolveMediaUrl(`/api/media/${SAMPLE_ID}`, 'https://agoraapp.azurewebsites.net/api'),
    `https://agoraapp.azurewebsites.net/api/media/${SAMPLE_ID}`,
  );
  assert.equal(
    resolveMediaUrl(`/api/media/${SAMPLE_ID}`, 'http://localhost:5071/api/'),
    `http://localhost:5071/api/media/${SAMPLE_ID}`,
  );
});

test('resolveMediaUrl leaves external URLs, empty strings, and non-media paths untouched', async () => {
  const { resolveMediaUrl } = await loadMedia();

  assert.equal(resolveMediaUrl('https://github.com/agora/repo', 'https://agoraapp.azurewebsites.net/api'), 'https://github.com/agora/repo');
  assert.equal(resolveMediaUrl('', 'https://agoraapp.azurewebsites.net/api'), '');
  assert.equal(resolveMediaUrl(null, 'https://agoraapp.azurewebsites.net/api'), null);
  assert.equal(resolveMediaUrl('/api/projects/123', 'https://agoraapp.azurewebsites.net/api'), '/api/projects/123');
});

test('resolveApiMediaPayload rewrites nested media paths without touching blobs or normal strings', async () => {
  const { resolveApiMediaPayload } = await loadMedia();
  const base = 'https://agoraapp.azurewebsites.net/api';

  const payload = {
    imageUrl: `/api/media/${SAMPLE_ID}`,
    title: 'Projeto Teste',
    items: [
      {
        authorPhotoUrl: `/api/media/${SAMPLE_ID}`,
        githubLink: 'https://github.com/agora/repo',
        contentBlocks: [
          { type: 'Image', url: `/api/media/${SAMPLE_ID}` },
          { type: 'Text', text: 'Texto normal' },
        ],
      },
    ],
  };

  const resolved = resolveApiMediaPayload(payload, base) as typeof payload;
  assert.equal(resolved.imageUrl, `https://agoraapp.azurewebsites.net/api/media/${SAMPLE_ID}`);
  assert.equal(resolved.items[0].authorPhotoUrl, `https://agoraapp.azurewebsites.net/api/media/${SAMPLE_ID}`);
  assert.equal(resolved.items[0].contentBlocks[0].url, `https://agoraapp.azurewebsites.net/api/media/${SAMPLE_ID}`);
  assert.equal(resolved.items[0].githubLink, 'https://github.com/agora/repo');
  assert.equal(resolved.items[0].contentBlocks[1].text, 'Texto normal');

  const buf = new ArrayBuffer(8);
  assert.equal(resolveApiMediaPayload(buf, base), buf);
});

test('getMediaCrossOrigin enables credentials only for internal /api/media endpoints', async () => {
  const { getMediaCrossOrigin } = await loadMedia();

  assert.equal(getMediaCrossOrigin(`/api/media/${SAMPLE_ID}`), 'use-credentials');
  assert.equal(getMediaCrossOrigin(`https://agoraapp.azurewebsites.net/api/media/${SAMPLE_ID}`), 'use-credentials');
  assert.equal(getMediaCrossOrigin(`http://localhost:5071/api/media/${SAMPLE_ID}`), 'use-credentials');

  assert.equal(getMediaCrossOrigin('https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800'), undefined);
  assert.equal(getMediaCrossOrigin('https://example.com/pic.png'), undefined);
  assert.equal(getMediaCrossOrigin('blob:http://localhost:5173/abc'), undefined);
  assert.equal(getMediaCrossOrigin('data:image/png;base64,AAA'), undefined);
  assert.equal(getMediaCrossOrigin(''), undefined);
  assert.equal(getMediaCrossOrigin(null), undefined);
  assert.equal(getMediaCrossOrigin(undefined), undefined);
});
