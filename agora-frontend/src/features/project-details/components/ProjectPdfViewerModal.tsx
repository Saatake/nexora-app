import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  LoaderCircle,
  Maximize,
  Minimize,
  Monitor,
  RotateCcw,
  ShieldCheck,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import api from '@/api/axios';
import {
  clampPage,
  clampZoom,
  extractPdfErrorMessage,
  parseFilenameFromContentDisposition,
  sanitizeDownloadFilename,
} from '../pdfViewerUtils';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

type ProjectPdfViewerModalProps = {
  projectId: string;
  projectTitle: string;
  fallbackFileName?: string | null;
  onClose: () => void;
  onDownloadRecorded?: (nextCount?: number) => void;
};

type PageDimensions = { width: number; height: number };

type PdfPageCanvasProps = {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  baseScale: number;
  zoom: number;
  defaultSize: PageDimensions;
  stageRef: React.RefObject<HTMLDivElement | null>;
  registerElement: (pageNumber: number, el: HTMLDivElement | null) => void;
};

const PdfPageCanvas = ({
  pdfDoc,
  pageNumber,
  baseScale,
  zoom,
  defaultSize,
  stageRef,
  registerElement,
}: PdfPageCanvasProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isNearViewport, setIsNearViewport] = useState(pageNumber <= 2);
  const [pageSize, setPageSize] = useState<PageDimensions>(defaultSize);
  const [isRendered, setIsRendered] = useState(false);

  const scale = Math.max(0.25, baseScale * zoom);

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      containerRef.current = node;
      registerElement(pageNumber, node);
    },
    [pageNumber, registerElement],
  );

  useEffect(() => {
    const el = containerRef.current;
    const root = stageRef.current;
    if (!el || !root) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsNearViewport(true);
        }
      },
      { root, rootMargin: '400px 0px', threshold: 0 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [stageRef]);

  useEffect(() => {
    if (!isNearViewport) return;

    let cancelled = false;
    let activeTask: RenderTask | null = null;

    const renderPage = async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        setPageSize({ width: baseViewport.width, height: baseViewport.height });

        const viewport = page.getViewport({ scale });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        const context = canvas.getContext('2d');
        if (!context) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
        canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;

        activeTask = page.render({
          canvas,
          canvasContext: context,
          viewport,
          transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
        });

        await activeTask.promise;
        if (!cancelled) {
          setIsRendered(true);
        }
      } catch (err: unknown) {
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          (err as { name?: string }).name === 'RenderingCancelledException'
        ) {
          return;
        }
      }
    };

    void renderPage();

    return () => {
      cancelled = true;
      activeTask?.cancel();
    };
  }, [isNearViewport, pdfDoc, pageNumber, scale]);

  const displayWidth = Math.max(120, Math.round(pageSize.width * scale));
  const displayHeight = Math.max(160, Math.round(pageSize.height * scale));

  return (
    <div
      ref={setRefs}
      data-page-number={pageNumber}
      style={{ width: `${displayWidth}px`, minHeight: `${displayHeight}px` }}
      className="relative mx-auto bg-white shadow-[0_8px_30px_rgba(15,23,42,0.12)] ring-1 ring-black/5 overflow-hidden"
    >
      {!isRendered && (
        <div
          style={{ width: `${displayWidth}px`, height: `${displayHeight}px` }}
          className="flex items-center justify-center bg-white text-xs text-slate-400"
        >
          <LoaderCircle size={18} className="animate-spin text-[var(--agora-accent)]" />
        </div>
      )}
      <canvas
        ref={canvasRef}
        className={`block ${isRendered ? 'opacity-100' : 'opacity-0 absolute inset-0'}`}
      />
      <span className="pointer-events-none absolute bottom-2 right-3 rounded bg-black/45 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white/90">
        {pageNumber}
      </span>
    </div>
  );
};

const ProjectPdfViewerModal = ({
  projectId,
  projectTitle,
  fallbackFileName,
  onClose,
  onDownloadRecorded,
}: ProjectPdfViewerModalProps) => {
  const modalRootRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pageElementsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const hasRecordedDownloadRef = useRef(false);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [basePageSize, setBasePageSize] = useState<PageDimensions>({ width: 595, height: 842 });
  const [stageWidth, setStageWidth] = useState(900);

  const [downloadBlob, setDownloadBlob] = useState<Blob | null>(null);
  const [downloadFileName, setDownloadFileName] = useState(() =>
    sanitizeDownloadFilename(fallbackFileName, projectTitle),
  );
  const [verificationCode, setVerificationCode] = useState<string | null>(null);
  const [downloadedNotice, setDownloadedNotice] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadToken, setReloadToken] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const registerPageElement = useCallback((pageNum: number, el: HTMLDivElement | null) => {
    if (el) {
      pageElementsRef.current.set(pageNum, el);
    } else {
      pageElementsRef.current.delete(pageNum);
    }
  }, []);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const updateWidth = () => {
      setStageWidth(stage.clientWidth);
    };
    updateWidth();

    const observer = new ResizeObserver(updateWidth);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let loadedDoc: PDFDocumentProxy | null = null;
    let loadingTask: PDFDocumentLoadingTask | null = null;
    let cancelled = false;

    const loadPdf = async () => {
      setIsLoading(true);
      setError('');
      setDownloadedNotice(false);
      hasRecordedDownloadRef.current = false;

      try {
        const response = await api.get<ArrayBuffer>(`/projects/${projectId}/download?mode=view`, {
          responseType: 'arraybuffer',
          signal: controller.signal,
        });
        if (cancelled) return;

        const rawBytes = new Uint8Array(response.data);
        const blob = new Blob([rawBytes], { type: 'application/pdf' });
        const copyForPdfJs = rawBytes.slice();

        const codeHeader = response.headers['x-agora-verification-code'] as string | undefined;
        const disposition = response.headers['content-disposition'] as string | undefined;
        const parsedName = parseFilenameFromContentDisposition(disposition);

        setDownloadBlob(blob);
        setVerificationCode(codeHeader?.trim() || null);
        setDownloadFileName(sanitizeDownloadFilename(parsedName ?? fallbackFileName, projectTitle));

        loadingTask = pdfjsLib.getDocument({ data: copyForPdfJs });
        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        const firstPage = await loadedDoc.getPage(1);
        const firstViewport = firstPage.getViewport({ scale: 1 });
        if (cancelled) {
          await loadingTask.destroy();
          return;
        }

        setBasePageSize({ width: firstViewport.width, height: firstViewport.height });
        setTotalPages(loadedDoc.numPages);
        setCurrentPage(1);
        setPdfDoc(loadedDoc);
      } catch (err: unknown) {
        if (cancelled || (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'ERR_CANCELED')) {
          return;
        }
        const responseData =
          err && typeof err === 'object' && 'response' in err
            ? (err as { response?: { data?: unknown } }).response?.data
            : undefined;
        setError(extractPdfErrorMessage(responseData));
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void loadPdf();

    return () => {
      cancelled = true;
      controller.abort();
      if (loadingTask) {
        void loadingTask.destroy().catch(() => undefined);
      }
    };
  }, [projectId, fallbackFileName, projectTitle, reloadToken]);

  const baseScale = useMemo(() => {
    const padding = stageWidth < 640 ? 24 : 64;
    const maxReadableWidth = Math.min(Math.max(260, stageWidth - padding), 880);
    return Math.max(0.25, maxReadableWidth / basePageSize.width);
  }, [stageWidth, basePageSize.width]);

  const jumpToPage = useCallback(
    (target: number) => {
      const next = clampPage(target, totalPages);
      setCurrentPage(next);
      const el = pageElementsRef.current.get(next);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [totalPages],
  );

  const handleStageScroll = useCallback(() => {
    const stage = stageRef.current;
    if (!stage || totalPages === 0) return;

    const stageRect = stage.getBoundingClientRect();
    const centerY = stageRect.top + stageRect.height * 0.35;

    let closestPage = currentPage;
    let closestDistance = Number.POSITIVE_INFINITY;

    pageElementsRef.current.forEach((el, pageNum) => {
      const rect = el.getBoundingClientRect();
      const pageMid = (rect.top + rect.bottom) / 2;
      const distance = Math.abs(pageMid - centerY);
      if (distance < closestDistance) {
        closestDistance = distance;
        closestPage = pageNum;
      }
    });

    if (closestPage !== currentPage) {
      setCurrentPage(closestPage);
    }
  }, [currentPage, totalPages]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault();
        jumpToPage(currentPage - 1);
      } else if (event.key === 'ArrowRight' || event.key === 'PageDown') {
        event.preventDefault();
        jumpToPage(currentPage + 1);
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        setZoom((z) => clampZoom(z + 0.15));
      } else if (event.key === '-') {
        event.preventDefault();
        setZoom((z) => clampZoom(z - 0.15));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, jumpToPage, currentPage]);

  const handleDownload = async () => {
    if (!downloadBlob) return;

    const blobUrl = URL.createObjectURL(downloadBlob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = downloadFileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);

    setDownloadedNotice(true);

    if (verificationCode && !hasRecordedDownloadRef.current) {
      hasRecordedDownloadRef.current = true;
      try {
        const res = await api.post<{ downloadCount?: number }>(
          `/projects/${projectId}/downloads/${encodeURIComponent(verificationCode)}/record-download`,
        );
        onDownloadRecorded?.(res.data?.downloadCount);
      } catch {
        // não interrompe o download local
      }
    }
  };

  const toggleFullscreen = async () => {
    if (!modalRootRef.current) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await modalRootRef.current.requestFullscreen();
      }
    } catch {
      // ignora se navegador bloquear fullscreen
    }
  };

  return createPortal(
    <div
      ref={modalRootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Leitor de PDF: ${projectTitle}`}
      className="fixed inset-0 z-50 flex flex-col bg-[#eceff3] dark:bg-[#14181b]"
    >
      {/* Topbar editorial 56px */}
      <header className="h-14 shrink-0 border-b border-[var(--agora-border)] bg-[var(--agora-panel)]/95 backdrop-blur-md px-3 sm:px-5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--agora-accent-bg)] text-[var(--agora-accent)]">
            <FileText size={16} />
          </div>
          <span
            className="truncate text-sm font-semibold text-[var(--agora-ink)] max-w-[160px] sm:max-w-[260px]"
            style={{ fontFamily: 'Space Grotesk, Manrope, sans-serif' }}
          >
            {projectTitle}
          </span>
          <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-[var(--agora-accent-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--agora-accent)] shrink-0">
            <ShieldCheck size={12} />
            Protegido pelo Ágora
          </span>
        </div>

        {/* Controles centrais */}
        {!isLoading && !error && totalPages > 0 && (
          <div className="hidden sm:flex items-center gap-1 rounded-lg border border-[var(--agora-border)] bg-[var(--agora-bg)]/80 px-1.5 py-1">
            <button
              type="button"
              onClick={() => jumpToPage(currentPage - 1)}
              disabled={currentPage <= 1}
              aria-label="Página anterior"
              className="rounded p-1 text-[var(--agora-ink)] hover:bg-[var(--agora-panel)] disabled:opacity-35 transition-colors"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="px-1.5 text-xs font-semibold tabular-nums text-[var(--agora-ink)]">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => jumpToPage(currentPage + 1)}
              disabled={currentPage >= totalPages}
              aria-label="Próxima página"
              className="rounded p-1 text-[var(--agora-ink)] hover:bg-[var(--agora-panel)] disabled:opacity-35 transition-colors"
            >
              <ChevronRight size={15} />
            </button>

            <span className="mx-1 h-4 w-px bg-[var(--agora-border)]" />

            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z - 0.15))}
              disabled={zoom <= 0.5}
              aria-label="Diminuir zoom"
              className="rounded p-1 text-[var(--agora-ink)] hover:bg-[var(--agora-panel)] disabled:opacity-35 transition-colors"
            >
              <ZoomOut size={15} />
            </button>
            <span className="min-w-[42px] text-center text-xs font-semibold tabular-nums text-[var(--agora-ink)]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z + 0.15))}
              disabled={zoom >= 2.5}
              aria-label="Aumentar zoom"
              className="rounded p-1 text-[var(--agora-ink)] hover:bg-[var(--agora-panel)] disabled:opacity-35 transition-colors"
            >
              <ZoomIn size={15} />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              title="Ajustar à largura"
              aria-label="Ajustar à largura"
              className="rounded p-1 text-[var(--agora-muted)] hover:bg-[var(--agora-panel)] hover:text-[var(--agora-ink)] transition-colors"
            >
              <Monitor size={14} />
            </button>
          </div>
        )}

        {/* Ações direita */}
        <div className="flex items-center gap-2 shrink-0">
          {downloadedNotice && (
            <span className="hidden lg:inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <Check size={12} />
              PDF baixado
            </span>
          )}

          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={!downloadBlob || isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--agora-accent)] hover:bg-[var(--agora-accent-hover)] disabled:opacity-50 px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-white transition-colors"
          >
            <Download size={15} />
            <span>Baixar PDF</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
            className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--agora-border)] text-[var(--agora-muted)] hover:text-[var(--agora-ink)] transition-colors"
          >
            {isFullscreen ? <Minimize size={15} /> : <Maximize size={15} />}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar leitor de PDF"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--agora-border)] text-[var(--agora-muted)] hover:bg-[var(--agora-bg)] hover:text-[var(--agora-ink)] transition-colors"
          >
            <X size={16} />
          </button>
        </div>
      </header>

      {/* Palco de leitura */}
      <div
        ref={stageRef}
        onScroll={handleStageScroll}
        className="flex-1 overflow-auto px-3 py-5 sm:px-6 sm:py-8"
      >
        {isLoading && (
          <div className="mx-auto max-w-[720px] space-y-4">
            <div className="flex items-center justify-center gap-2 py-4 text-sm font-medium text-[var(--agora-muted)]">
              <LoaderCircle size={18} className="animate-spin text-[var(--agora-accent)]" />
              Preparando documento protegido...
            </div>
            <div className="aspect-[1/1.414] w-full rounded bg-white/80 dark:bg-white/10 animate-pulse shadow-sm" />
          </div>
        )}

        {!isLoading && error && (
          <div className="mx-auto mt-16 max-w-md rounded-2xl border border-rose-200 bg-[var(--agora-panel)] p-6 text-center shadow-lg">
            <p className="text-sm font-medium text-rose-600">{error}</p>
            <button
              type="button"
              onClick={() => setReloadToken((n) => n + 1)}
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[var(--agora-accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--agora-accent-hover)]"
            >
              <RotateCcw size={14} />
              Tentar novamente
            </button>
          </div>
        )}

        {!isLoading && !error && pdfDoc && totalPages > 0 && (
          <div className="space-y-6 pb-8">
            {Array.from({ length: totalPages }, (_, index) => index + 1).map((pageNumber) => (
              <PdfPageCanvas
                key={pageNumber}
                pdfDoc={pdfDoc}
                pageNumber={pageNumber}
                baseScale={baseScale}
                zoom={zoom}
                defaultSize={basePageSize}
                stageRef={stageRef}
                registerElement={registerPageElement}
              />
            ))}
          </div>
        )}
      </div>

      {/* Barra compacta no mobile */}
      {!isLoading && !error && totalPages > 0 && (
        <div className="sm:hidden shrink-0 border-t border-[var(--agora-border)] bg-[var(--agora-panel)] px-4 py-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => jumpToPage(currentPage - 1)}
              disabled={currentPage <= 1}
              aria-label="Página anterior"
              className="rounded border border-[var(--agora-border)] p-1.5 text-[var(--agora-ink)] disabled:opacity-35"
            >
              <ChevronLeft size={15} />
            </button>
            <span className="text-xs font-semibold tabular-nums text-[var(--agora-ink)]">
              {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => jumpToPage(currentPage + 1)}
              disabled={currentPage >= totalPages}
              aria-label="Próxima página"
              className="rounded border border-[var(--agora-border)] p-1.5 text-[var(--agora-ink)] disabled:opacity-35"
            >
              <ChevronRight size={15} />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z - 0.15))}
              disabled={zoom <= 0.5}
              aria-label="Diminuir zoom"
              className="rounded border border-[var(--agora-border)] p-1.5 text-[var(--agora-ink)] disabled:opacity-35"
            >
              <ZoomOut size={15} />
            </button>
            <span className="min-w-[38px] text-center text-xs font-semibold tabular-nums text-[var(--agora-ink)]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z + 0.15))}
              disabled={zoom >= 2.5}
              aria-label="Aumentar zoom"
              className="rounded border border-[var(--agora-border)] p-1.5 text-[var(--agora-ink)] disabled:opacity-35"
            >
              <ZoomIn size={15} />
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
};

export default ProjectPdfViewerModal;
