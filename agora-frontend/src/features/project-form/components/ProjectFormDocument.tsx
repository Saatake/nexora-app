import React, { useRef, useState } from 'react';
import { CheckCircle2, FileText, FileUp, LoaderCircle, RefreshCw, Sparkles } from 'lucide-react';

type Props = {
  fileUrl: string;
  uploadedFileName: string;
  isUploading: boolean;
  uploadError: string;
  onSelectPdf: (file: File) => void | Promise<void>;
  canExtractWithAi?: boolean;
  isExtractingPdf?: boolean;
  extractMessage?: string;
  onExtractWithAi?: (file?: File) => void | Promise<void>;
  selectedFile?: File | null;
};

const ProjectFormDocument = ({
  fileUrl,
  uploadedFileName,
  isUploading,
  uploadError,
  onSelectPdf,
  canExtractWithAi = false,
  isExtractingPdf = false,
  extractMessage = '',
  onExtractWithAi,
  selectedFile,
}: Props) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const aiInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void onSelectPdf(file);
  };

  return (
    <section className="bg-[var(--agora-panel)] border border-[var(--agora-border)] rounded-xl shadow-[var(--agora-shadow)] p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-[var(--agora-ink)]">Documento do projeto (PDF)</h2>
            <span className="rounded-full bg-[var(--agora-accent-bg)] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[var(--agora-accent)]">
              Obrigatório
            </span>
          </div>
          <p className="mt-1 text-sm text-[var(--agora-muted)]">
            Arquivo principal do trabalho acadêmico. Ele será exibido no leitor protegido do Ágora com marca d&apos;água invisível antifraude.
          </p>
        </div>

        {(isUploading || isExtractingPdf) && (
          <span className="inline-flex items-center gap-2 text-xs font-medium text-[var(--agora-accent)]">
            <LoaderCircle size={15} className="animate-spin" />
            {isExtractingPdf ? 'Analisando PDF com IA...' : 'Enviando PDF...'}
          </span>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void onSelectPdf(file);
          event.target.value = '';
        }}
      />

      {fileUrl ? (
        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-emerald-500/30 bg-[var(--agora-accent-bg)]/45 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--agora-accent)] text-white">
              <FileText size={19} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--agora-ink)]">
                {uploadedFileName || 'Documento do projeto.pdf'}
              </p>
              <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--agora-accent)]">
                <CheckCircle2 size={13} />
                PDF principal anexado e protegido
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isUploading || isExtractingPdf}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[var(--agora-border)] bg-[var(--agora-panel)] px-3.5 py-2 text-xs font-semibold text-[var(--agora-ink)] hover:border-[var(--agora-accent)] hover:text-[var(--agora-accent)] disabled:opacity-50 transition-colors"
          >
            <RefreshCw size={14} />
            Trocar PDF
          </button>
        </div>
      ) : (
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-8 text-center transition-colors ${
            isDragging
              ? 'border-[var(--agora-accent)] bg-[var(--agora-accent-bg)]/50'
              : 'border-[var(--agora-border)] hover:border-[var(--agora-accent)]/60'
          }`}
        >
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--agora-accent-bg)] text-[var(--agora-accent)]">
            <FileUp size={20} />
          </div>
          <p className="text-sm font-semibold text-[var(--agora-ink)]">
            Arraste e solte o PDF do seu projeto aqui
          </p>
          <p className="mt-1 text-xs text-[var(--agora-muted)]">
            Apenas formato PDF · tamanho máximo de 20 MB
          </p>
          <button
            type="button"
            disabled={isUploading || isExtractingPdf}
            onClick={() => fileInputRef.current?.click()}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[var(--agora-accent)] hover:bg-[var(--agora-accent-hover)] disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors"
          >
            <FileUp size={15} />
            Selecionar PDF
          </button>
        </div>
      )}

      {uploadError && (
        <p role="alert" className="mt-3 text-sm font-medium text-rose-600">
          {uploadError}
        </p>
      )}

      {canExtractWithAi && onExtractWithAi && (
        <div className="mt-4 flex flex-col gap-3 rounded-xl border border-[var(--agora-accent)]/25 bg-[var(--agora-accent-bg)]/40 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--agora-accent)]">
              <Sparkles size={15} />
              <span>Preencher formulário automaticamente com IA</span>
            </div>
            <p className="text-xs text-[var(--agora-muted)]">
              {selectedFile
                ? `Use o PDF "${selectedFile.name}" já enviado para preencher título, resumo, descrição, orientador e seções de texto automaticamente.`
                : 'Envie um PDF para anexá-lo como documento principal e preencher título, resumo, descrição, orientador e seções de texto automaticamente.'}
            </p>
            {extractMessage && (
              <p className="text-xs font-semibold text-[var(--agora-accent)] pt-0.5">{extractMessage}</p>
            )}
          </div>

          <div className="shrink-0">
            <input
              ref={aiInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void onExtractWithAi(file);
                event.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={isExtractingPdf || isUploading}
              onClick={() => {
                if (selectedFile) {
                  void onExtractWithAi(selectedFile);
                } else {
                  aiInputRef.current?.click();
                }
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-[var(--agora-accent)] bg-[var(--agora-panel)] hover:bg-[var(--agora-accent)] hover:text-white disabled:opacity-60 px-4 py-2 text-xs sm:text-sm font-semibold text-[var(--agora-accent)] transition-colors"
            >
              <Sparkles size={14} />
              {isExtractingPdf
                ? 'Analisando PDF...'
                : selectedFile
                  ? 'Preencher com este PDF'
                  : 'Enviar e preencher com IA'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default ProjectFormDocument;
