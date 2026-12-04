import test from 'node:test';
import assert from 'node:assert/strict';
import { createProjectSubmission } from './projectSubmission.ts';
import type { ProjectContentBlockDraft } from './projectContent.ts';

const block = (type: ProjectContentBlockDraft['type'], url: string, sortOrder = 0): ProjectContentBlockDraft => ({
  id: `block-${sortOrder}`,
  type,
  url,
  sortOrder,
});

const VALID_PDF = '/api/media/11111111-2222-3333-4444-555555555555';

test('createProjectSubmission requires the primary project PDF unless explicitly optional', () => {
  assert.throws(() => createProjectSubmission({
    title: 'Projeto sem PDF',
    category: 'Tcc',
    description: 'Descrição do projeto',
    tags: [],
    authorContribution: '',
    collaborators: [],
    contentBlocks: [],
    githubLink: '',
    fileUrl: '',
  }), /PDF/i);
});

test('createProjectSubmission sends content blocks, dedicated video pitch at order 0, canonical tags and contributions', () => {
  const payload = createProjectSubmission({
    title: 'Pesquisa sobre memória',
    category: 'PesquisaCientifica',
    description: 'Pesquisa interdisciplinar',
    tags: ['História', 'Pesquisa qualitativa'],
    authorContribution: 'Conduzi as entrevistas e analisei os dados.',
    authorRole: 'Coordenação',
    collaborators: [{ id: 'member-1', name: 'Ana', role: 'Pesquisa', contribution: 'Revisão bibliográfica' }],
    contentBlocks: [
      { id: 'txt-1', type: 'Text', text: 'Metodologia aplicada', sortOrder: 0 },
    ],
    videoPitchUrl: 'https://youtu.be/abcdefghijk',
    videoPitchCaption: 'Pitch oficial',
    githubLink: '',
    fileUrl: VALID_PDF,
  });

  assert.deepEqual(payload.selectedTags, ['História', 'Pesquisa qualitativa']);
  assert.equal(payload.authorContribution, 'Conduzi as entrevistas e analisei os dados.');
  assert.equal(payload.authorRole, 'Coordenação');
  assert.deepEqual(payload.collaborators, [{ id: 'member-1', role: 'Pesquisa', contribution: 'Revisão bibliográfica' }]);
  assert.equal(payload.fileUrl, VALID_PDF);
  assert.equal(payload.contentBlocks.length, 2);
  assert.equal(payload.contentBlocks[0].type, 'YouTube');
  assert.equal(payload.contentBlocks[0].sortOrder, 0);
  assert.equal(payload.contentBlocks[0].caption, 'Pitch oficial');
  assert.equal(payload.contentBlocks[1].type, 'Text');
  assert.equal(payload.contentBlocks[1].sortOrder, 1);
  assert.equal(payload.githubLink, '');
});

test('createProjectSubmission rejects unsafe or invalid video pitch URL before request', () => {
  assert.throws(() => createProjectSubmission({
    title: 'Projeto',
    category: 'Tcc',
    description: 'Descrição',
    tags: [],
    authorContribution: '',
    collaborators: [],
    contentBlocks: [],
    videoPitchUrl: 'https://youtube.com.evil.test/watch?v=abcdefghijk',
    githubLink: '',
    fileUrl: VALID_PDF,
  }), /YouTube/i);
});

test('legacy Github and PDF links remain represented when editing projects', () => {
  const payload = createProjectSubmission({
    title: 'Projeto legado',
    category: 'Tcc',
    description: 'Descrição',
    tags: [],
    authorContribution: '',
    collaborators: [],
    contentBlocks: [],
    githubLink: 'https://github.com/agora/projeto',
    fileUrl: 'https://files.example.test/paper.pdf',
  });
  assert.equal(payload.githubLink, 'https://github.com/agora/projeto');
  assert.equal(payload.fileUrl, 'https://files.example.test/paper.pdf');
  assert.deepEqual(payload.contentBlocks, []);
});

test('one project cannot submit more than one YouTube video pitch', () => {
  assert.throws(() => createProjectSubmission({
    title: 'Projeto',
    category: 'Outro',
    description: 'Descrição',
    tags: [],
    authorContribution: '',
    authorRole: '',
    collaborators: [],
    contentBlocks: [block('YouTube', 'https://youtu.be/abcdefghijk', 0), block('YouTube', 'https://youtu.be/zyxwvutsrqp', 1)],
    githubLink: '',
    fileUrl: VALID_PDF,
  }), /vídeo pitch/i);
});
