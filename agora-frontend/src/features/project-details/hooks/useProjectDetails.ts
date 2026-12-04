import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '@/api/axios';
import { useAuth } from '@/contexts/AuthContext';
import { parseFilenameFromContentDisposition, sanitizeDownloadFilename } from '../pdfViewerUtils';
import type { Project, Evaluation } from '../types';

export const useProjectDetails = () => {
  const { id } = useParams();
  const { user } = useAuth();

  const [project, setProject] = useState<Project | null>(null);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const projectId = useMemo(() => id?.trim() ?? '', [id]);

  const canEvaluate = useMemo(() => {
    if (!user || !project) return false;
    if (project.authorId === user.id) return false;
    return !evaluations.some((e) => e.evaluatorId === user.id);
  }, [user, project, evaluations]);

  const teamMembers = useMemo(() => {
    if (!project?.teamMembers) return [];
    return project.teamMembers.split(',').map((s) => s.trim()).filter(Boolean);
  }, [project]);

  const latestEval = evaluations.length > 0 ? evaluations[evaluations.length - 1] : null;

  useEffect(() => {
    if (!projectId) return;
    let isMounted = true;
    const loadProject = async () => {
      setIsLoading(true);
      setError('');
      try {
        const [projectResponse, evaluationResponse] = await Promise.all([
          api.get<Project>(`/projects/${projectId}`),
          api.get<Evaluation[]>(`/projects/${projectId}/evaluations`),
        ]);
        if (!isMounted) return;
        setProject(projectResponse.data);
        setEvaluations(evaluationResponse.data ?? []);

        if (!user || projectResponse.data.authorId !== user.id) {
          api.post(`/projects/${projectId}/views`).catch(() => undefined);
        }
      } catch {
        if (isMounted) setError('Não foi possível carregar o projeto.');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };
    loadProject();
    return () => {
      isMounted = false;
    };
  }, [projectId, user]);

  const refreshProjectAndEvals = async () => {
    const [evalRes, projRes] = await Promise.all([
      api.get<Evaluation[]>(`/projects/${projectId}/evaluations`),
      api.get<Project>(`/projects/${projectId}`),
    ]);
    setEvaluations(evalRes.data ?? []);
    setProject(projRes.data);
  };

  const updateDownloadCount = useCallback((nextCount?: number) => {
    setProject((prev) => {
      if (!prev) return prev;
      if (typeof nextCount === 'number' && Number.isFinite(nextCount)) {
        return { ...prev, downloadCount: nextCount };
      }
      if (user && prev.authorId === user.id) {
        return prev;
      }
      return { ...prev, downloadCount: prev.downloadCount + 1 };
    });
  }, [user]);

  const handleDownloadBlock = useCallback(async (blockId: number, fallbackCaption?: string | null) => {
    if (!projectId || !Number.isFinite(blockId) || blockId <= 0) return;
    try {
      const response = await api.get<Blob>(`/projects/${projectId}/blocks/${blockId}/download`, {
        responseType: 'blob',
      });
      const contentDisposition = response.headers['content-disposition'] as string | undefined;
      const parsedName = parseFilenameFromContentDisposition(contentDisposition);
      const filename = sanitizeDownloadFilename(parsedName, fallbackCaption || project?.title || 'documento');

      const blobUrl = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);

      updateDownloadCount();
    } catch {
      setError('Não foi possível baixar o documento anexo.');
    }
  }, [projectId, project, updateDownloadCount]);

  return {
    project,
    evaluations,
    isLoading,
    error,
    setError,
    projectId,
    canEvaluate,
    teamMembers,
    latestEval,
    user,
    updateDownloadCount,
    handleDownloadBlock,
    refreshProjectAndEvals,
  };
};
