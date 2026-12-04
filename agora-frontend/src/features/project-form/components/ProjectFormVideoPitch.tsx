import { Video, X } from 'lucide-react';
import { getYouTubeEmbedUrl } from '../projectContent';

type Props = {
  videoPitchUrl: string;
  setVideoPitchUrl: (url: string) => void;
  videoPitchCaption: string;
  setVideoPitchCaption: (caption: string) => void;
};

const inputCls =
  'w-full px-4 py-3 border border-[var(--agora-border)] rounded bg-[var(--agora-input-bg)] focus:ring-1 focus:ring-[var(--agora-accent)] focus:border-[var(--agora-accent)] transition-all text-sm font-medium text-[var(--agora-ink)] placeholder:text-[var(--agora-muted)] outline-none';

const ProjectFormVideoPitch = ({
  videoPitchUrl,
  setVideoPitchUrl,
  videoPitchCaption,
  setVideoPitchCaption,
}: Props) => {
  const trimmedUrl = videoPitchUrl.trim();
  const embedUrl = trimmedUrl ? getYouTubeEmbedUrl(trimmedUrl) : null;
  const hasInvalidUrl = Boolean(trimmedUrl && !embedUrl);

  return (
    <section className="bg-[var(--agora-panel)] border border-[var(--agora-border)] rounded-xl shadow-[var(--agora-shadow)] p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Video size={18} className="text-[var(--agora-accent)]" />
            <h2 className="text-lg font-semibold text-[var(--agora-ink)]">Vídeo pitch</h2>
            <span className="rounded-full bg-[var(--agora-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--agora-muted)]">
              Opcional
            </span>
          </div>
          <p className="mt-1 text-sm text-[var(--agora-muted)]">
            Cole um link do YouTube para exibir o vídeo de apresentação em destaque na página do projeto.
          </p>
        </div>

        {trimmedUrl && (
          <button
            type="button"
            onClick={() => {
              setVideoPitchUrl('');
              setVideoPitchCaption('');
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[var(--agora-muted)] hover:bg-[var(--agora-bg)] hover:text-rose-600 transition-colors"
          >
            <X size={14} />
            Limpar
          </button>
        )}
      </div>

      <div className="mt-4 space-y-3">
        <div>
          <label htmlFor="video-pitch-url" className="text-sm font-semibold text-[var(--agora-ink)]">
            Link do YouTube
          </label>
          <input
            id="video-pitch-url"
            type="url"
            value={videoPitchUrl}
            onChange={(event) => setVideoPitchUrl(event.target.value)}
            placeholder="https://www.youtube.com/watch?v=..."
            className={`mt-1.5 ${inputCls}`}
          />
          {hasInvalidUrl && (
            <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
              Informe um link HTTPS válido do YouTube (ex.: youtube.com/watch?v=... ou youtu.be/...).
            </p>
          )}
        </div>

        {trimmedUrl && (
          <div>
            <label htmlFor="video-pitch-caption" className="text-sm font-semibold text-[var(--agora-ink)]">
              Legenda do vídeo (opcional)
            </label>
            <input
              id="video-pitch-caption"
              type="text"
              value={videoPitchCaption}
              onChange={(event) => setVideoPitchCaption(event.target.value)}
              maxLength={300}
              placeholder="Ex: Demonstração do protótipo funcionando na bancada"
              className={`mt-1.5 ${inputCls}`}
            />
          </div>
        )}

        {embedUrl && (
          <div className="mt-3 aspect-video overflow-hidden rounded-xl bg-black border border-[var(--agora-border)]">
            <iframe
              title="Prévia do vídeo pitch"
              src={embedUrl}
              className="h-full w-full"
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
        )}
      </div>
    </section>
  );
};

export default ProjectFormVideoPitch;
