import { getYouTubeEmbedUrl, validateProjectContentBlock, type ProjectContentBlockDraft } from './projectContent.ts';

export type ProjectSubmissionInput = {
  title: string;
  category: string;
  description: string;
  tags: string[];
  authorContribution: string;
  authorRole?: string;
  collaborators: Array<{ id: string; name?: string; role?: string; contribution?: string }>;
  contentBlocks: ProjectContentBlockDraft[];
  videoPitchUrl?: string;
  videoPitchCaption?: string;
  githubLink: string;
  fileUrl: string;
  requirePdf?: boolean;
};

export const createProjectSubmission = (input: ProjectSubmissionInput) => {
  const requirePdf = input.requirePdf ?? true;
  if (requirePdf && !input.fileUrl.trim()) {
    throw new Error('Envie o PDF principal do projeto antes de publicar.');
  }

  const trimmedPitchUrl = input.videoPitchUrl?.trim() ?? '';
  const trimmedPitchCaption = input.videoPitchCaption?.trim() ?? '';
  if (trimmedPitchUrl && !getYouTubeEmbedUrl(trimmedPitchUrl)) {
    throw new Error('Informe um link válido de vídeo do YouTube.');
  }
  if (trimmedPitchCaption.length > 300) {
    throw new Error('A legenda do vídeo pitch pode ter no máximo 300 caracteres.');
  }

  const errors = input.contentBlocks.map(validateProjectContentBlock).filter(Boolean);
  const blockYouTubeCount = input.contentBlocks.filter((block) => block.type === 'YouTube').length;
  const totalYouTubeCount = blockYouTubeCount + (trimmedPitchUrl ? 1 : 0);
  if (totalYouTubeCount > 1) errors.push('Um projeto pode ter apenas um vídeo pitch.');

  const totalBlocks = input.contentBlocks.length + (trimmedPitchUrl ? 1 : 0);
  if (totalBlocks > 30) errors.push('Um projeto pode ter no máximo 30 blocos de conteúdo.');
  if (errors.length) throw new Error(errors[0] ?? 'Revise os conteúdos do projeto.');

  const normalizedBlocks = trimmedPitchUrl
    ? [
        {
          type: 'YouTube' as const,
          text: null,
          url: trimmedPitchUrl,
          caption: trimmedPitchCaption || null,
          sortOrder: 0,
        },
        ...input.contentBlocks.map(({ type, text, url, caption }, idx) => ({
          type,
          text: text?.trim() || null,
          url: url?.trim() || null,
          caption: caption?.trim() || null,
          sortOrder: idx + 1,
        })),
      ]
    : input.contentBlocks.map(({ type, text, url, caption, sortOrder }) => ({
        type,
        text: text?.trim() || null,
        url: url?.trim() || null,
        caption: caption?.trim() || null,
        sortOrder,
      }));

  return {
    title: input.title.trim(),
    category: input.category,
    description: input.description,
    selectedTags: [...new Set(input.tags.map((tag) => tag.trim()).filter(Boolean))],
    authorContribution: input.authorContribution.trim(),
    authorRole: input.authorRole?.trim() || null,
    collaborators: input.collaborators.map(({ id, role, contribution }) => ({ id, role: role?.trim() || null, contribution: contribution?.trim() || null })),
    collaboratorIds: input.collaborators.map(({ id }) => id),
    contentBlocks: normalizedBlocks,
    githubLink: input.githubLink.trim(),
    fileUrl: input.fileUrl.trim(),
  };
};
