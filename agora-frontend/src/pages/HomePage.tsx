import { useRef, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Check, Download, Eye, Star } from 'lucide-react';
import AgoraLogo from '@/components/AgoraLogo';
import RoleBadge from '@/components/RoleBadge';
import HomeHeader from '@/features/home/components/HomeHeader';
import ScrollBookHero from '@/features/home/components/ScrollBookHero';
import {
  homeAreaIcons,
  homeAudiences,
  homeFeatures,
  homeNavLinks,
  homeSteps,
} from '@/features/home/constants/homeContent';
import { featuredProjects } from '@/features/home/constants/featuredProjects';
import { useReveal } from '@/features/home/hooks/useReveal';
import { THEMATIC_AREAS, THEMATIC_AREA_LABELS } from '@/constants/thematicAreas';

const formatCount = (n: number) => new Intl.NumberFormat('pt-BR').format(n);

/** Atraso escalonado para a revelação ao rolar. */
const delay = (index: number, step = 70): CSSProperties =>
  ({ '--reveal-delay': `${index * step}ms` }) as CSSProperties;

/** Rótulo pequeno de seção (sentence case, sem caixa-alta gritada). */
const Eyebrow = ({ children, light = false }: { children: string; light?: boolean }) => (
  <p
    className={`mb-4 flex items-center gap-3 text-sm font-medium ${
      light ? 'text-[#7fdca8]' : 'text-[var(--agora-accent)]'
    }`}
  >
    <span
      className={`h-px w-8 ${light ? 'bg-[#7fdca8]/60' : 'bg-[var(--agora-accent)]/60'}`}
      aria-hidden="true"
    />
    {children}
  </p>
);

const HomePage = () => {
  const mainRef = useRef<HTMLElement>(null);
  useReveal(mainRef);

  return (
    <div className="min-h-screen bg-[var(--agora-bg)] text-[var(--agora-ink)] selection:bg-[#34a96c]/20">
      <HomeHeader />

      {/* Hero em tela cheia com animação do livro guiada pelo scroll */}
      <ScrollBookHero />

      <main ref={mainRef}>
        {/* Recursos: título fixo à esquerda, cartões à direita */}
        <section
          id="recursos"
          className="relative z-20 -mt-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-16 pb-24 sm:pb-32"
        >
          <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-5">
              <div className="lg:sticky lg:top-28" data-reveal>
                <Eyebrow>Para quem constrói e para quem avalia</Eyebrow>
                <h2 className="text-4xl sm:text-5xl leading-[1.05] text-[var(--agora-ink)]">
                  Feito para valorizar o que você constrói na universidade
                </h2>
                <p className="mt-5 max-w-md text-base leading-relaxed text-[var(--agora-muted)]">
                  Estrutura pensada para alunos documentarem melhor e professores avaliarem com
                  clareza.
                </p>
                <Link
                  to="/register"
                  className="group mt-8 inline-flex items-center gap-2 text-sm font-semibold text-[var(--agora-accent)] hover:text-[var(--agora-accent-hover)] transition-colors"
                >
                  Criar minha conta
                  <ArrowRight
                    size={16}
                    className="transition-transform duration-200 ease-out group-hover:translate-x-0.5"
                  />
                </Link>
              </div>
            </div>

            <ol className="grid gap-4 sm:grid-cols-2 lg:col-span-7 lg:pt-2">
              {homeFeatures.map((feature, index) => {
                const Icon = feature.icon;
                return (
                  <li
                    key={feature.title}
                    data-reveal
                    style={delay(index)}
                    className="group relative rounded-2xl border border-[var(--agora-border)] bg-[var(--agora-panel)] p-7 shadow-xs transition-[box-shadow,border-color,translate] duration-300 ease-out hover:-translate-y-1 hover:border-[var(--agora-accent)]/25 hover:shadow-lg"
                  >
                    <div className="flex items-start justify-between">
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--agora-accent-bg)] text-[var(--agora-accent)] transition-colors duration-300 group-hover:bg-[var(--agora-accent)] group-hover:text-white">
                        <Icon size={20} aria-hidden="true" />
                      </span>
                      <span className="font-[family-name:var(--font-display)] text-sm tabular-nums text-[var(--agora-muted)]/70">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                    </div>
                    <h3 className="mt-6 text-[22px] leading-snug text-[var(--agora-ink)]">
                      {feature.title}
                    </h3>
                    <p className="mt-2 text-[15px] leading-relaxed text-[var(--agora-muted)]">
                      {feature.desc}
                    </p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* Áreas temáticas: catálogo oficial da plataforma */}
        <section aria-label="Áreas temáticas" className="border-y border-[var(--agora-border)] bg-[var(--agora-panel)]">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-center lg:gap-12 lg:px-8">
            <p className="flex-shrink-0 text-sm font-medium text-[var(--agora-muted)] lg:max-w-[11rem]">
              Projetos de todas as áreas temáticas
            </p>
            <ul className="flex flex-wrap gap-2.5">
              {THEMATIC_AREAS.map((area, index) => {
                const Icon = homeAreaIcons[area];
                return (
                  <li
                    key={area}
                    data-reveal
                    style={delay(index, 50)}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--agora-border)] bg-[var(--agora-bg)] px-4 py-2 text-sm font-medium text-[var(--agora-ink)]"
                  >
                    <Icon size={15} className="text-[var(--agora-accent)]" aria-hidden="true" />
                    {THEMATIC_AREA_LABELS[area]}
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        {/* Projetos em destaque: o primeiro ocupa mais espaço, os demais acompanham */}
        <section id="projetos" className="py-24 sm:py-32">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div
              data-reveal
              className="mb-14 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between"
            >
              <div>
                <Eyebrow>Exemplos publicados</Eyebrow>
                <h2 className="text-4xl sm:text-5xl leading-[1.05]">Projetos em destaque</h2>
                <p className="mt-4 max-w-md text-base text-[var(--agora-muted)]">
                  Trabalhos acadêmicos que já ganharam visibilidade na plataforma.
                </p>
              </div>
              <Link
                to="/login"
                className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--agora-accent)] hover:text-[var(--agora-accent-hover)] transition-colors"
              >
                Entrar para explorar todos
                <ArrowUpRight
                  size={16}
                  className="transition-transform duration-200 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </Link>
            </div>

            <div className="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-6">
              {featuredProjects.map((project, index) => (
                <Link
                  key={project.id}
                  to="/login"
                  data-reveal
                  style={delay(index, 90)}
                  className={`group flex flex-col ${
                    index === 0 ? 'lg:col-span-4 lg:row-span-2' : 'lg:col-span-2'
                  } ${index === 0 ? 'sm:col-span-2' : ''}`}
                >
                  <div
                    className={`relative overflow-hidden rounded-2xl bg-slate-100 shadow-sm ring-1 ring-black/5 transition-shadow duration-300 group-hover:shadow-xl ${
                      index === 0 ? 'aspect-[16/9]' : 'aspect-[4/3]'
                    }`}
                  >
                    <img
                      src={project.imageUrl}
                      alt={project.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.03]"
                    />
                    <span className="absolute left-4 top-4 rounded-full bg-[#101a15]/80 px-3 py-1 text-xs font-semibold text-white">
                      {project.category}
                    </span>
                    <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-bold tabular-nums text-[var(--agora-ink)]">
                      <Star size={12} className="fill-amber-400 text-amber-400" aria-hidden="true" />
                      {project.averageGrade.toFixed(1)}
                    </span>
                  </div>

                  <h3
                    className={`mt-5 leading-snug text-[var(--agora-ink)] transition-colors group-hover:text-[var(--agora-accent)] ${
                      index === 0 ? 'text-3xl' : 'text-xl line-clamp-2'
                    }`}
                  >
                    {project.title}
                  </h3>

                  <p className="mt-2 text-[15px] leading-relaxed text-[var(--agora-muted)] line-clamp-2">
                    {project.description}
                  </p>

                  <div className="mt-auto flex items-center justify-between pt-5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-[var(--agora-accent)] text-xs font-bold text-white">
                        {project.authorName.charAt(0).toUpperCase()}
                      </span>
                      <span className="truncate text-sm text-[var(--agora-muted)] max-w-[130px]">
                        {project.authorName}
                      </span>
                      <RoleBadge role={project.authorRoleType} />
                    </div>
                    <div className="flex flex-shrink-0 items-center gap-3 text-xs tabular-nums text-[var(--agora-muted)]">
                      <span className="inline-flex items-center gap-1">
                        <Eye size={13} aria-hidden="true" />
                        {formatCount(project.viewCount)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Download size={13} aria-hidden="true" />
                        {formatCount(project.downloadCount)}
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Como funciona: faixa escura, etapas ligadas por uma linha */}
        <section id="como-funciona" className="relative overflow-hidden bg-[#13201a] py-24 text-white sm:py-32">
          <div
            className="pointer-events-none absolute inset-0"
            aria-hidden="true"
            style={{
              backgroundImage:
                'radial-gradient(700px 360px at 85% 0%, rgba(52,169,108,0.18), transparent 70%), radial-gradient(520px 300px at 0% 100%, rgba(251,211,125,0.07), transparent 70%)',
            }}
          />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div data-reveal className="mb-16 max-w-2xl">
              <Eyebrow light>Em três etapas</Eyebrow>
              <h2 className="text-4xl sm:text-5xl leading-[1.05] text-white">Como funciona</h2>
              <p className="mt-4 max-w-md text-base text-slate-300">
                Do envio do trabalho ao feedback dos professores, sem burocracia no meio.
              </p>
            </div>

            <ol className="relative grid gap-12 md:grid-cols-3 md:gap-10">
              <span
                aria-hidden="true"
                className="absolute left-0 right-0 top-6 hidden h-px bg-gradient-to-r from-[#34a96c]/70 via-white/15 to-transparent md:block"
              />
              {homeSteps.map((item, index) => {
                const Icon = item.icon;
                return (
                  <li key={item.step} data-reveal style={delay(index, 120)} className="relative">
                    <span className="relative flex h-12 w-12 items-center justify-center rounded-full border border-[#34a96c]/40 bg-[#13201a] text-[#7fdca8] shadow-[0_0_0_6px_#13201a]">
                      <Icon size={20} aria-hidden="true" />
                    </span>
                    <p className="mt-8 font-[family-name:var(--font-display)] text-sm tabular-nums text-[#7fdca8]">
                      Etapa {item.step}
                    </p>
                    <h3 className="mt-2 text-2xl text-white">{item.title}</h3>
                    <p className="mt-3 max-w-sm text-[15px] leading-relaxed text-slate-300">
                      {item.desc}
                    </p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* Sobre: missão + para quem é */}
        <section id="sobre" className="py-24 sm:py-32">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="lg:col-span-3" data-reveal>
                <Eyebrow>Sobre o Ágora</Eyebrow>
              </div>
              <blockquote className="lg:col-span-9" data-reveal>
                <p className="font-[family-name:var(--font-display)] text-3xl font-medium leading-[1.2] tracking-tight text-[var(--agora-ink)] sm:text-4xl lg:text-5xl">
                  Nossa missão é facilitar o acesso a feedback qualificado, promovendo a evolução
                  contínua dos{' '}
                  <span className="text-[var(--agora-accent)]">projetos universitários.</span>
                </p>
              </blockquote>
            </div>

            <div className="mt-16 grid gap-5 md:grid-cols-2 lg:ml-[25%]">
              {homeAudiences.map((audience, index) => {
                const Icon = audience.icon;
                const dark = index === 1;
                return (
                  <div
                    key={audience.title}
                    data-reveal
                    style={delay(index, 110)}
                    className={`rounded-3xl p-8 sm:p-9 ${
                      dark
                        ? 'bg-[#13201a] text-white shadow-xl'
                        : 'border border-[var(--agora-border)] bg-[var(--agora-panel)] shadow-sm'
                    }`}
                  >
                    <span
                      className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                        dark ? 'bg-[#34a96c]/15 text-[#7fdca8]' : 'bg-[var(--agora-accent-bg)] text-[var(--agora-accent)]'
                      }`}
                    >
                      <Icon size={20} aria-hidden="true" />
                    </span>
                    <h3 className={`mt-6 text-2xl ${dark ? 'text-white' : 'text-[var(--agora-ink)]'}`}>
                      {audience.title}
                    </h3>
                    <p className={`mt-2 text-[15px] ${dark ? 'text-slate-300' : 'text-[var(--agora-muted)]'}`}>
                      {audience.desc}
                    </p>
                    <ul className="mt-6 space-y-3">
                      {audience.points.map((point) => (
                        <li key={point} className="flex items-start gap-3 text-[15px] leading-relaxed">
                          <Check
                            size={17}
                            className={`mt-0.5 flex-shrink-0 ${dark ? 'text-[#7fdca8]' : 'text-[var(--agora-accent)]'}`}
                            aria-hidden="true"
                          />
                          <span className={dark ? 'text-slate-200' : 'text-[var(--agora-ink)]'}>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* CTA final */}
        <section className="pb-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div
              data-reveal
              className="relative flex flex-col items-start justify-between gap-8 overflow-hidden rounded-3xl bg-[#13201a] px-6 py-12 text-white shadow-xl sm:px-12 sm:py-16 lg:flex-row lg:items-center"
            >
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  backgroundImage:
                    'radial-gradient(520px 320px at 92% 20%, rgba(52,169,108,0.28), transparent 70%), radial-gradient(420px 260px at 0% 110%, rgba(251,211,125,0.10), transparent 70%)',
                }}
              />
              <div className="relative z-10 max-w-xl space-y-3">
                <h2 className="text-3xl leading-tight sm:text-5xl">
                  Pronto para publicar seu próximo projeto?
                </h2>
                <p className="text-base text-slate-300">
                  Crie sua conta acadêmica como aluno ou professor e faça parte da comunidade Ágora.
                </p>
              </div>
              <div className="relative z-10 flex flex-wrap items-center gap-x-6 gap-y-3">
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#34a96c] px-6 py-3.5 text-sm font-bold text-[#052e16] transition-colors hover:bg-[#3dbb7b]"
                >
                  Criar minha conta
                  <ArrowRight size={17} />
                </Link>
                <Link
                  to="/login"
                  className="text-sm font-semibold text-white/80 underline decoration-white/30 underline-offset-4 transition-colors hover:text-white hover:decoration-white/70"
                >
                  Já tenho cadastro
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#0e1812] text-slate-400">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-12 lg:px-8">
          <div className="md:col-span-6 space-y-4">
            <AgoraLogo size="md" className="text-white" />
            <p className="max-w-sm text-sm leading-relaxed text-slate-400">
              Plataforma acadêmica para publicar, avaliar e dar visibilidade aos projetos feitos na
              universidade.
            </p>
          </div>
          <nav aria-label="Navegação do rodapé" className="md:col-span-3">
            <p className="text-sm font-semibold text-white">Navegação</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {homeNavLinks.map((item) => (
                <li key={item.href}>
                  <a href={item.href} className="transition-colors hover:text-white">
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div className="md:col-span-3">
            <p className="text-sm font-semibold text-white">Conta</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/login" className="transition-colors hover:text-white">
                  Entrar
                </Link>
              </li>
              <li>
                <Link to="/register" className="transition-colors hover:text-white">
                  Criar conta
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <p className="mx-auto max-w-7xl px-4 py-6 text-xs text-slate-500 sm:px-6 lg:px-8">
            © {new Date().getFullYear()} Ágora — Plataforma Acadêmica de Projetos.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;
