import React, { useRef, useState } from 'react';
import api from '@/api/axios';

const isPdfFile = (file: File) =>
  file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

export const useProjectFileUpload = () => {
  const [fileUrl, setFileUrl] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');

  const [imageUrl, setImageUrl] = useState('');
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const uploadContentImage = async (file: File): Promise<string> => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('Use imagens JPG, PNG ou WEBP.');
    if (file.size > 5_000_000) throw new Error('Cada imagem deve ter no máximo 5 MB.');
    const formData = new FormData(); formData.append('file', file);
    const response = await api.post('/uploads/project-content-image', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
    if (!response.data.url) throw new Error('O servidor não retornou o endereço da imagem.');
    return response.data.url;
  };

  const uploadContentDocument = async (file: File): Promise<string> => {
    if (!isPdfFile(file) || file.size > 20_000_000) throw new Error('Envie um PDF de até 20 MB.');
    const formData = new FormData(); formData.append('file', file);
    const response = await api.post('/uploads/project-file', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
    if (!response.data.url) throw new Error('O servidor não retornou o endereço do PDF.');
    return response.data.url;
  };

  const uploadPrimaryPdf = async (file: File): Promise<string | null> => {
    setUploadError('');
    if (!isPdfFile(file)) {
      setUploadError('Envie apenas arquivos no formato PDF.');
      return null;
    }
    if (file.size > 20_000_000) {
      setUploadError('Arquivo acima de 20 MB.');
      return null;
    }
    try {
      setIsUploading(true);
      const formData = new FormData();
      formData.append('file', file);
      const response = await api.post('/uploads/project-file', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const url = (response.data.url as string | undefined) ?? '';
      setFileUrl(url);
      setUploadedFileName((response.data.fileName as string | undefined) ?? file.name);
      return url;
    } catch {
      setUploadError('Não foi possível enviar o PDF.');
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  const handleCoverFileSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setUploadError('Imagem deve ser JPG, PNG ou WEBP.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => setCropSrc(e.target?.result as string);
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const handleCropConfirm = async (blob: Blob) => {
    setCropSrc(null);
    const previewUrl = URL.createObjectURL(blob);
    setCoverPreview(previewUrl);
    setIsUploadingCover(true);
    try {
      const formData = new FormData();
      formData.append('file', blob, 'cover.jpg');
      const response = await api.post('/uploads/project-cover', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setImageUrl(response.data.url ?? '');
    } catch {
      setUploadError('Não foi possível enviar a imagem de capa.');
      setCoverPreview(null);
    } finally {
      setIsUploadingCover(false);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    await uploadPrimaryPdf(file);
  };

  return {
    fileUrl,
    setFileUrl,
    isUploading,
    uploadError,
    setUploadError,
    uploadedFileName,
    setUploadedFileName,
    imageUrl,
    setImageUrl,
    coverPreview,
    setCoverPreview,
    cropSrc,
    setCropSrc,
    isUploadingCover,
    coverInputRef,
    handleCoverFileSelected,
    handleCropConfirm,
    handleFileUpload,
    uploadPrimaryPdf,
    uploadContentImage,
    uploadContentDocument,
  };
};
