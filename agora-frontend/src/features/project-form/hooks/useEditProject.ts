import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '@/api/axios';
import { useAuth } from '@/contexts/AuthContext';
import type { ProjectCategory } from '../types';
import type { ThematicArea } from '@/constants/thematicAreas';
import type { CollaboratorUser } from '@/components/UserTagInput';
import { useProjectFileUpload } from './useProjectFileUpload';
import { createProjectSubmission } from '../projectSubmission';
import type { ProjectContentBlockDraft } from '../projectContent';

export const useEditProject = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user: currentUser } = useAuth();

  const [isLoading, setIsLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ProjectCategory>('Tcc');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [githubLink, setGithubLink] = useState('');
  const [thematicArea, setThematicArea] = useState<ThematicArea>('TecnologiaInovacao');
  const [tags, setTags] = useState<string[]>([]);
  const [authorContribution, setAuthorContribution] = useState('');
  const [authorRole, setAuthorRole] = useState('');
  const [contentBlocks, setContentBlocks] = useState<ProjectContentBlockDraft[]>([]);
  const [videoPitchUrl, setVideoPitchUrl] = useState('');
  const [videoPitchCaption, setVideoPitchCaption] = useState('');
  const [advisor, setAdvisor] = useState('');
  const [collaborators, setCollaborators] = useState<CollaboratorUser[]>([]);
  const [isPrivate, setIsPrivate] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const fileUpload = useProjectFileUpload();

  useEffect(() => {
    const loadProject = async () => {
      if (!id) {
        navigate('/projects');
        return;
      }
      setIsLoading(true);
      setError('');
      try {
        const response = await api.get(`/projects/${id}`);
        const project = response.data;
        setTitle(project.title);
        setCategory(project.category as ProjectCategory);
        setSummary(project.summary || '');
        setDescription(project.description);
        setGithubLink(project.githubLink);
        fileUpload.setFileUrl(project.fileUrl || '');
        fileUpload.setUploadedFileName(
          project.originalFileName || (project.hasFile || project.fileUrl ? 'Documento do projeto.pdf' : ''),
        );
        setThematicArea((project.thematicArea as ThematicArea) || 'TecnologiaInovacao');
        setTags(project.selectedTags?.length ? project.selectedTags : (project.tags || '').split(',').map((tag: string) => tag.trim()).filter(Boolean));
        setAuthorContribution(project.authorContribution || '');
        setAuthorRole(project.authorRole || '');

        const rawBlocks = (project.contentBlocks || []) as Array<
          Omit<ProjectContentBlockDraft, 'id'> & { id?: string | number }
        >;
        const pitchBlock = rawBlocks.find((block) => block.type === 'YouTube');
        if (pitchBlock) {
          setVideoPitchUrl(pitchBlock.url || '');
          setVideoPitchCaption(pitchBlock.caption || '');
        }
        setContentBlocks(
          rawBlocks
            .filter((block) => block.type !== 'YouTube')
            .map((block, sortOrder) => ({
              ...block,
              sortOrder,
              id: String(block.id ?? crypto.randomUUID()),
            })),
        );

        setAdvisor(project.advisor || '');
        fileUpload.setImageUrl(project.imageUrl || '');
        setIsPrivate(project.isPrivate || false);
        if (project.imageUrl) fileUpload.setCoverPreview(project.imageUrl);
        if (project.collaborators?.length > 0) setCollaborators(project.collaborators);
      } catch {
        setError('Não foi possível carregar o projeto.');
      } finally {
        setIsLoading(false);
      }
    };
    loadProject();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setIsSaving(true);
    try {
      const submission = createProjectSubmission({
        title,
        category,
        description,
        tags,
        authorContribution,
        authorRole,
        collaborators,
        contentBlocks,
        videoPitchUrl,
        videoPitchCaption,
        githubLink,
        fileUrl: fileUpload.fileUrl,
        requirePdf: true,
      });
      await api.put(`/projects/${id}`, {
        ...submission,
        summary,
        thematicArea,
        advisor,
        imageUrl: fileUpload.imageUrl,
        isPrivate,
      });
      navigate('/projects');
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        (err instanceof Error ? err.message : '') ||
        'Não foi possível atualizar o projeto.';
      setError(message);
    } finally {
      setIsSaving(false);
    }
  };

  return {
    isLoading,
    title, setTitle,
    category, setCategory,
    summary, setSummary,
    description, setDescription,
    githubLink, setGithubLink,
    thematicArea, setThematicArea,
    tags, setTags,
    authorContribution, setAuthorContribution,
    authorRole, setAuthorRole,
    contentBlocks, setContentBlocks,
    videoPitchUrl, setVideoPitchUrl,
    videoPitchCaption, setVideoPitchCaption,
    advisor, setAdvisor,
    collaborators, setCollaborators,
    isPrivate, setIsPrivate,
    isSaving,
    error,
    currentUser,
    fileUpload,
    handleSubmit,
    navigateBack: () => navigate('/projects'),
  };
};
