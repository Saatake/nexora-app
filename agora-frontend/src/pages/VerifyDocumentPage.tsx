import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  FileCheck2,
  FileUp,
  FileWarning,
  Hash,
  LoaderCircle,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserCircle2,
} from 'lucide-react';
import api from '@/api/axios';
import AppShell from '@/components/AppShell';
import AgoraLogo from '@/components/AgoraLogo';
import { useAuth } from '@/contexts/AuthContext';
import { formatCategory, formatDate } from '@/shared/utils/formatters';

type VerificationProject = {
  publicId: string;
  title: string;
  authorName: string;
  authorCourse?: string | null;
  advisor?: string | null;
  category: string;
  publishedAt: string;
  originalFileSha256?: string | null;
  originalFileName?: string | null;
};

type VerificationDownloader = {
  name: string;
  role: string;
  course?: string | null;
  action: string;
  downloadedAt: string;
};

type VerificationResponse = {
  status: 'AuthenticWithTrace' | 'OriginalFileMatch' | 'Tampered' | 'InvalidPdf' | 'NotFound';
  message: string;
  isAuthentic: boolean;
  isTampered: boolean;
  watermarkSource?: string | null;
  verificationCode?: string | null;
  fileSha256?: string | null;
  project?: VerificationProject | null;
  downloader?: VerificationDownloader | null;
};

const formatWatermarkSource = (source?: string | null) => {
  if (source === 'InvisiblePageLayer') return 'Camada invisível assinada (páginas do PDF)';
  if (source === 'DocumentMetadata') return 'Metadados criptográficos assinados';
  return 'Registro no Ágora';
};

const formatDateTime = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
};

const VerifyDocumentContent = ({ routeCode }: { routeCode?: string }) => {
  const { isAuthenticated, isLoading: isAuthLoading } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [codeInput, setCodeInput] = useState(routeCode ?? '');
  const [selectedFileName, setSelectedFileName] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isVerifying, setIsVerifying] = useState(Boolean(routeCode));
  const [error, setError] = useState('');
  const [result, setResult] = useState<VerificationResponse | null>(null);

  const verifyByCode = useCallback(async (rawCode: string) => {
    const trimmed = rawCode.trim().toUpperCase();
    if (!trimmed) {
      setError('Informe um código no formato AGR-XXXX-XXXX.');
      return;
    }

    setError('');
    setSelectedFileName('');
    setIsVerifying(true);
    try {
      const response = await api.get<VerificationResponse>(`/verification/${encodeURIComponent(trimmed)}`);
      setResult(response.data);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Não foi possível verificar o código informado.');
      setResult(null);
    } finally {
      setIsVerifying(false);
    }
  }, []);

  const verifyByPdf = useCallback(async (file: File) => {
    setError('');
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Envie apenas arquivos no formato PDF.');
      return;
    }
    if (file.size > 20_000_000) {
      setError('O PDF excede o limite de 20 MB.');
      return;
    }

    setSelectedFileName(file.name);
    setIsVerifying(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const response = await api.post<VerificationResponse>('/verification/pdf', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setResult(response.data);
      if (response.data.verificationCode) {
        setCodeInput(response.data.verificationCode);
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg || 'Não foi possível inspecionar o PDF enviado.');
      setResult(null);
    } finally {
      setIsVerifying(false);
    }
  }, []);

  useEffect(() => {
    const trimmed = routeCode?.trim().toUpperCase();
    if (!trimmed) return;
    let active = true;
    api
      .get<VerificationResponse>(`/verification/${encodeURIComponent(trimmed)}`)
      .then((response) => {
        if (active) {
          setResult(response.data);
          setError('');
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
        setError(msg || 'Não foi possível verificar o código informado.');
        setResult(null);
      })
      .finally(() => {
        if (active) setIsVerifying(false);
      });
    return () => {
      active = false;
    };
  }, [routeCode]);

  const handleCodeSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void verifyByCode(codeInput);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void verifyByPdf(file);
  };

  const content = (
    <div className="space-y-6 max-w-4xl">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* Verificação por upload de PDF */}
        <section className="rounded-xl border border-[var(--agora-border)] bg-[var(--agora-panel)] p-6 shadow-[var(--agora-shadow)] flex flex-col">
          <div className="flex items-center gap-2 text-base font-bold text-[var(--agora-ink)]">
            <FileCheck2 size={18} className="text-[var(--agora-accent)]" />
            <h2>Verificar arquivo PDF</h2>
          </div>
          <p className="mt-1 text-xs sm:text-sm text-[var(--agora-muted)]">
            Lê a marca d&apos;água invisível assinada e valida o hash SHA-256 contra os trabalhos originais do Ágora.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void verifyByPdf(file);
              event.target.value = '';
            }}
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed px-5 py-7 text-center transition-colors ${
              isDragging
                ? 'border-[var(--agora-accent)] bg-[var(--agora-accent-bg)]/50'
                : 'border-[var(--agora-border)] hover:border-[var(--agora-accent)]/60'
            }`}
          >
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-[var(--agora-accent-bg)] text-[var(--agora-accent)]">
              <FileUp size={19} />
            </div>
            <p className="text-sm font-semibold text-[var(--agora-ink)]">
              {selectedFileName || 'Arraste o PDF suspeito aqui'}
            </p>
            <p className="mt-1 text-xs text-[var(--agora-muted)]">Máximo 20 MB · inspeção forense instantânea</p>
            <button
              type="button"
              disabled={isVerifying}
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[var(--agora-accent)] hover:bg-[var(--agora-accent-hover)] disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              {isVerifying ? <LoaderCircle size={14} className="animate-spin" /> : <FileUp size={14} />}
              Selecionar PDF
            </button>
          </div>
        </section>

        {/* Verificação por código AGR */}
        <section className="rounded-xl border border-[var(--agora-border)] bg-[var(--agora-panel)] p-6 shadow-[var(--agora-shadow)] flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-base font-bold text-[var(--agora-ink)]">
              <Hash size={18} className="text-[var(--agora-accent)]" />
              <h2>Consultar por código</h2>
            </div>
            <p className="mt-1 text-xs sm:text-sm text-[var(--agora-muted)]">
              Informe um código de rastreio emitido pelo Ágora para confirmar autoria e anterioridade.
            </p>
          </div>

          <form onSubmit={handleCodeSubmit} className="mt-5 space-y-3">
            <div>
              <label htmlFor="verification-code" className="text-xs font-semibold text-[var(--agora-ink)]">
                Código de verificação
              </label>
              <input
                id="verification-code"
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="AGR-XXXX-XXXX"
                className="mt-1.5 w-full rounded-lg border border-[var(--agora-border)] bg-[var(--agora-input-bg)] px-3.5 py-2.5 font-mono text-sm uppercase text-[var(--agora-ink)] outline-none focus:border-[var(--agora-accent)] focus:ring-1 focus:ring-[var(--agora-accent)]"
              />
            </div>
            <button
              type="submit"
              disabled={isVerifying || !codeInput.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--agora-accent)] bg-[var(--agora-accent-bg)] hover:bg-[var(--agora-accent)] hover:text-white disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-[var(--agora-accent)] transition-colors"
            >
              {isVerifying ? <LoaderCircle size={15} className="animate-spin" /> : <Search size={15} />}
              Verificar código
            </button>
          </form>
        </section>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Laudo */}
      {result && (
        <section
          aria-live="polite"
          className={`rounded-2xl border p-6 shadow-[var(--agora-shadow)] ${
            result.isAuthentic
              ? 'border-emerald-500/35 bg-[var(--agora-panel)]'
              : result.isTampered
                ? 'border-rose-400/50 bg-[var(--agora-panel)]'
                : 'border-amber-400/40 bg-[var(--agora-panel)]'
          }`}
        >
          <div className="flex flex-wrap items-start gap-3">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                result.isAuthentic
                  ? 'bg-emerald-500/15 text-emerald-600'
                  : result.isTampered
                    ? 'bg-rose-500/15 text-rose-600'
                    : 'bg-amber-500/15 text-amber-600'
              }`}
            >
              {result.isAuthentic ? (
                <ShieldCheck size={22} />
              ) : result.isTampered ? (
                <ShieldAlert size={22} />
              ) : (
                <FileWarning size={22} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold text-[var(--agora-ink)]">
                  {result.status === 'AuthenticWithTrace'
                    ? 'Documento Autêntico com Rastreio Ágora'
                    : result.status === 'OriginalFileMatch'
                      ? 'Correspondência Exata com Original (SHA-256)'
                      : result.status === 'Tampered'
                        ? 'Assinatura Adulterada ou Inválida'
                        : result.status === 'InvalidPdf'
                          ? 'Arquivo PDF Inválido'
                          : 'Nenhum Registro Encontrado'}
                </h3>
                {result.verificationCode && (
                  <span className="rounded-full bg-[var(--agora-bg)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--agora-ink)] border border-[var(--agora-border)]">
                    {result.verificationCode}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-[var(--agora-muted)]">{result.message}</p>
            </div>
          </div>

          {result.project && (
            <div className="mt-6 grid grid-cols-1 gap-4 border-t border-[var(--agora-border)] pt-5 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--agora-muted)]">Projeto original</p>
                {isAuthenticated ? (
                  <Link
                    to={`/projects/${result.project.publicId}`}
                    className="mt-1 inline-block text-base font-bold text-[var(--agora-accent)] hover:underline"
                  >
                    {result.project.title}
                  </Link>
                ) : (
                  <p className="mt-1 text-base font-bold text-[var(--agora-ink)]">{result.project.title}</p>
                )}
                <p className="mt-1 text-xs text-[var(--agora-muted)]">
                  Categoria: {formatCategory(result.project.category)}
                </p>
              </div>

              <div className="space-y-1.5 text-sm">
                <p className="inline-flex items-center gap-1.5 text-[var(--agora-ink)] font-semibold">
                  <UserCircle2 size={15} className="text-[var(--agora-accent)]" />
                  Autor original: {result.project.authorName}
                </p>
                {result.project.authorCourse && (
                  <p className="text-xs text-[var(--agora-muted)]">Curso: {result.project.authorCourse}</p>
                )}
                {result.project.advisor && (
                  <p className="text-xs text-[var(--agora-muted)]">Orientador: {result.project.advisor}</p>
                )}
                <p className="inline-flex items-center gap-1.5 text-xs text-[var(--agora-muted)]">
                  <Calendar size={13} />
                  Publicado em {formatDate(result.project.publishedAt)} (prova de anterioridade)
                </p>
              </div>
            </div>
          )}

          {(result.watermarkSource || result.fileSha256) && (
            <div className="mt-4 rounded-xl border border-[var(--agora-border)] bg-[var(--agora-bg)]/60 p-4 text-xs space-y-1.5">
              {result.watermarkSource && (
                <p className="text-[var(--agora-ink)]">
                  <span className="font-semibold">Origem da assinatura:</span>{' '}
                  {formatWatermarkSource(result.watermarkSource)}
                </p>
              )}
              {result.fileSha256 && (
                <p className="break-all font-mono text-[var(--agora-muted)]">
                  <span className="font-sans font-semibold text-[var(--agora-ink)]">SHA-256:</span> {result.fileSha256}
                </p>
              )}
            </div>
          )}

          {result.downloader && (
            <div className="mt-4 rounded-xl border border-emerald-500/30 bg-[var(--agora-accent-bg)]/50 p-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--agora-accent)]">
                <UserCheck size={15} />
                <span>Rastreio da cópia (visível apenas para autor e professores)</span>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs text-[var(--agora-muted)]">Obtido por</p>
                  <p className="font-semibold text-[var(--agora-ink)]">{result.downloader.name}</p>
                  {result.downloader.course && (
                    <p className="text-xs text-[var(--agora-muted)]">{result.downloader.course}</p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-[var(--agora-muted)]">Perfil / Ação</p>
                  <p className="font-semibold text-[var(--agora-ink)]">
                    {result.downloader.role || 'Usuário'} ·{' '}
                    {result.downloader.action === 'View' ? 'Leitura no leitor' : 'Download do PDF'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[var(--agora-muted)]">Data e hora</p>
                  <p className="font-semibold text-[var(--agora-ink)] tabular-nums">
                    {formatDateTime(result.downloader.downloadedAt)}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );

  if (isAuthLoading) return null;

  if (isAuthenticated) {
    return (
      <AppShell
        title="Verificar autenticidade de PDF"
        subtitle="Confirme autoria, anterioridade e rastreio criptográfico de cópias baixadas do Ágora."
        showSearch={false}
      >
        {content}
      </AppShell>
    );
  }

  return (
    <div className="min-h-screen agora-shell px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex items-center justify-between gap-4 border-b border-[var(--agora-border)] pb-5">
          <AgoraLogo className="text-[var(--agora-ink)]" />
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--agora-border)] bg-[var(--agora-panel)] px-3.5 py-2 text-sm font-medium text-[var(--agora-muted)] hover:text-[var(--agora-ink)] transition-colors"
          >
            <ArrowLeft size={15} />
            Voltar ao início
          </Link>
        </header>

        <div>
          <h1
            className="text-2xl sm:text-3xl font-bold text-[var(--agora-ink)]"
            style={{ fontFamily: 'Space Grotesk, Manrope, sans-serif' }}
          >
            Verificar autenticidade de PDF
          </h1>
          <p className="mt-1 text-sm text-[var(--agora-muted)]">
            Confirme se um trabalho acadêmico é autêntico e verifique sua data de publicação no Ágora.
          </p>
        </div>

        {content}
      </div>
    </div>
  );
};

const VerifyDocumentPage = () => {
  const { code } = useParams();
  return <VerifyDocumentContent key={code ?? 'default'} routeCode={code} />;
};

export default VerifyDocumentPage;
