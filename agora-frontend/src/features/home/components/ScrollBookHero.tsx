import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { useBookScrollEngine } from '../hero/useBookScrollEngine';

const HEADING_FONT = { fontFamily: 'var(--font-display)' } as const;

const useIsMobileView = () => {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isMobile;
};

const HeroBadge = () => (
  <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/35 px-3.5 py-1.5 text-xs font-medium text-slate-200">
    <span className="h-1.5 w-1.5 rounded-full bg-[#7fdca8]" aria-hidden="true" />
    TCC, UPX e Iniciação Científica
  </p>
);

/** Mobile: banner estático (sem trilha longa de scroll nem esticamento vertical). */
const MobileHero = () => (
  <section className="relative min-h-[100svh] bg-[#101a15] text-white overflow-hidden flex flex-col justify-between pt-24 pb-12">
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <img
        src="/book-frames/frame-0082.jpg"
        alt="Livro Ágora aberto com projetos acadêmicos"
        className="h-full w-full object-cover object-[70%_38%] scale-[1.03]"
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(16,22,19,0.78) 0%, rgba(16,22,19,0.32) 38%, rgba(16,22,19,0.72) 78%, #f4f2ec 100%)',
        }}
      />
    </div>

    <div className="relative z-10 mx-auto max-w-xl px-5 my-auto space-y-5 pt-16 pb-8">
      <HeroBadge />
      <h1
        className="text-3xl sm:text-4xl font-bold tracking-tight leading-[1.1] text-white drop-shadow-sm"
        style={HEADING_FONT}
      >
        Onde trabalhos acadêmicos ganham <span className="text-[#7fdca8]">visibilidade real.</span>
      </h1>
      <p className="text-sm sm:text-base text-slate-200/95 leading-relaxed">
        Publique TCCs, UPXs e iniciações científicas, receba avaliações de professores e
        transforme o que você construiu na faculdade em vitrine.
      </p>
      <div className="flex flex-wrap items-center gap-3 pt-2">
        <Link
          to="/register"
          className="inline-flex items-center gap-2 rounded-xl bg-[#34a96c] hover:bg-[#2b9560] text-[#052e16] px-5 py-3.5 text-sm font-bold shadow-lg transition-colors"
        >
          Começar gratuitamente
          <ArrowRight size={17} />
        </Link>
        <a
          href="#projetos"
          className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-black/50 text-white px-5 py-3.5 text-sm font-semibold transition-colors"
        >
          Ver destaques
        </a>
      </div>
    </div>
  </section>
);

const DesktopHero = () => {
  const {
    firstFrameReady,
    track,
    canvas,
    sparkles,
    intro,
    leftScrim,
    outro,
    bottomBlend,
    endVeil,
    scrollHint,
    progressBar,
  } = useBookScrollEngine();

  return (
    <section ref={track} className="relative h-[320vh] bg-[#f4f2ec] text-white">
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#14211b]">
        {/* Primeiro quadro imediato enquanto o canvas ainda não tem imagem */}
        <img
          src="/book-frames/frame-0001.jpg"
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ease-out ${
            firstFrameReady ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        />

        <canvas ref={canvas} className="absolute inset-0 h-full w-full block" />
        <canvas
          ref={sparkles}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full block"
        />

        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-32"
          style={{
            background: 'linear-gradient(to bottom, rgba(16,20,18,0.65) 0%, transparent 100%)',
          }}
        />

        <div
          ref={leftScrim}
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 20% 50%, rgba(14,18,16,0.72) 0%, rgba(14,18,16,0.32) 48%, transparent 78%)',
          }}
        />

        <div
          ref={endVeil}
          style={{ opacity: 0 }}
          className="pointer-events-none absolute inset-0 bg-[#f4f2ec] z-10"
        />

        <div
          ref={bottomBlend}
          style={{
            opacity: 0,
            background:
              'linear-gradient(to bottom, rgba(244, 242, 236,0) 0%, rgba(244, 242, 236,0.16) 32%, rgba(244, 242, 236,0.52) 64%, rgba(244, 242, 236,0.88) 86%, #f4f2ec 100%)',
          }}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-56 sm:h-72 z-10"
        />

        {/* ATO 1: livro fechado + chamada principal */}
        <div
          ref={intro}
          style={{ willChange: 'transform, opacity' }}
          className="absolute inset-0 z-20 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-28 pb-10 flex flex-col justify-between"
        >
          <div className="max-w-xl space-y-5 my-auto">
            <HeroBadge />
            <h1
              className="text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-tight leading-[1.06] text-white drop-shadow-sm"
              style={HEADING_FONT}
            >
              Onde trabalhos acadêmicos ganham{' '}
              <span className="text-[#7fdca8]">visibilidade real.</span>
            </h1>
            <p className="text-base sm:text-lg text-slate-200/90 max-w-md leading-relaxed">
              Publique TCCs, UPXs e iniciações científicas, receba avaliações de professores e
              transforme o que você construiu na faculdade em vitrine.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-[#34a96c] hover:bg-[#2b9560] text-[#052e16] px-6 py-3.5 text-sm font-bold shadow-lg transition-colors"
              >
                Começar gratuitamente
                <ArrowRight size={17} />
              </Link>
              <a
                href="#projetos"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-black/40 hover:bg-black/55 text-white px-5 py-3.5 text-sm font-semibold transition-colors"
              >
                Ver destaques
              </a>
            </div>
          </div>

          <div
            ref={scrollHint}
            className="self-center inline-flex flex-col items-center gap-1 text-xs font-medium text-white/80"
          >
            <span className="tracking-wide">Role para abrir os projetos</span>
            <ChevronDown size={18} className="animate-bounce text-[#7fdca8] motion-reduce:animate-none" />
          </div>
        </div>

        {/* ATO 3: livro aberto + card compacto.
            Sem backdrop-blur: re-borrar um canvas que muda a cada frame é caro. */}
        <div
          ref={outro}
          style={{ opacity: 0, willChange: 'transform, opacity' }}
          className="absolute inset-0 z-20 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-24 pb-24 flex items-end lg:items-center pointer-events-none"
        >
          <div className="max-w-md rounded-2xl border border-white/15 bg-[#101a15]/92 p-6 sm:p-7 shadow-2xl space-y-4">
            <h2
              className="text-2xl sm:text-3xl font-bold text-white leading-tight tracking-tight"
              style={HEADING_FONT}
            >
              Tire seus projetos do papel e dê vida à sua trajetória.
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              Cada trabalho publicado recebe feedback estruturado dos docentes, soma pontos no
              ranking e constrói seu acervo acadêmico no Ágora.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 rounded-xl bg-[#34a96c] hover:bg-[#2b9560] text-[#052e16] px-5 py-3 text-sm font-bold transition-colors"
              >
                Publicar meu projeto
                <ArrowRight size={16} />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-white px-4 py-3 text-sm font-semibold transition-colors"
              >
                Entrar
              </Link>
            </div>
          </div>
        </div>

        <div
          ref={progressBar}
          style={{ opacity: 0, transform: 'scaleX(0)', willChange: 'transform' }}
          className="pointer-events-none absolute bottom-0 inset-x-0 h-[2px] origin-left bg-[#34a96c] z-30"
        />
      </div>
    </section>
  );
};

const ScrollBookHero = () => (useIsMobileView() ? <MobileHero /> : <DesktopHero />);

export default ScrollBookHero;
