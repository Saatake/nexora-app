import assert from 'node:assert/strict';
import { test } from 'node:test';

type PdfViewerUtils = typeof import('./pdfViewerUtils.ts');

async function loadUtils(): Promise<PdfViewerUtils> {
  return await import('./pdfViewerUtils.ts');
}

test('clampZoom keeps zoom factor inside 0.5..2.5 and falls back on non-finite values', async () => {
  const { clampZoom } = await loadUtils();

  assert.equal(clampZoom(0.1), 0.5);
  assert.equal(clampZoom(4.2), 2.5);
  assert.equal(clampZoom(1.25), 1.25);
  assert.equal(clampZoom(Number.NaN), 1);
});

test('clampPage bounds current page between 1 and totalPages', async () => {
  const { clampPage } = await loadUtils();

  assert.equal(clampPage(0, 10), 1);
  assert.equal(clampPage(-3, 10), 1);
  assert.equal(clampPage(15, 10), 10);
  assert.equal(clampPage(4, 10), 4);
  assert.equal(clampPage(2, 0), 1);
});

test('parseFilenameFromContentDisposition extracts filename* and quoted/unquoted filenames', async () => {
  const { parseFilenameFromContentDisposition } = await loadUtils();

  assert.equal(
    parseFilenameFromContentDisposition(`attachment; filename="tcc-joao.pdf"; filename*=UTF-8''TCC%20Jo%C3%A3o.pdf`),
    'TCC João.pdf',
  );
  assert.equal(
    parseFilenameFromContentDisposition('inline; filename="artigo-final.pdf"'),
    'artigo-final.pdf',
  );
  assert.equal(parseFilenameFromContentDisposition('attachment; filename=relatorio.pdf'), 'relatorio.pdf');
  assert.equal(parseFilenameFromContentDisposition(undefined), null);
});

test('sanitizeDownloadFilename removes unsafe chars and enforces .pdf extension', async () => {
  const { sanitizeDownloadFilename } = await loadUtils();

  assert.equal(sanitizeDownloadFilename('Meu: Projeto/2026*'), 'Meu Projeto2026.pdf');
  assert.equal(sanitizeDownloadFilename('tcc.PDF'), 'tcc.PDF');
  assert.equal(sanitizeDownloadFilename('', 'Sistema Ágora'), 'Sistema Ágora.pdf');
  assert.equal(sanitizeDownloadFilename('', ''), 'documento-agora.pdf');
});
