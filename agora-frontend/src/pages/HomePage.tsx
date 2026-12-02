import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Download, Eye, Star } from 'lucide-react';
import AgoraLogo from '@/components/AgoraLogo';
import RoleBadge from '@/components/RoleBadge';
import HomeHeader from '@/features/home/components/HomeHeader';
import ScrollBookHero from '@/features/home/components/ScrollBookHero';
import { homeFeatures, homeSteps } from '@/features/home/constants/homeContent';
import { featuredProjects } from '@/features/home/constants/featuredProjects';

const formatCount = (n: number) => new Intl.NumberFormat('pt-BR').format(n);

/** Rótulo pequeno de seção (sentence case, sem caixa-alta gritada). */
const Eyebrow = ({ children }: { children: string }) => (
  <p className="mb-4 flex items-center gap-3 text-sm font-medium text-[var(--agora-accent)]">
    <span className="h-px w-8 bg-[var(--agora-accent)]/60" aria-hidden="true" />
    {children}
  </p>
);

const HomePage = () => {
  return (
    <div className="min-h-screen bg-[var(--agora-bg)] text-[var(--agora-ink)] selection:bg-[#34a96c]/20">
      <HomeHeader />

      {/* Hero em tela cheia com animação do livro guiada pelo scroll */}
      <ScrollBookHero />

      <main>
        {/* Recursos: título fixo à esquerda, lista editorial à direita (sem cartões) */}
        <section
          id="recursos"
          className="relative z-20 -mt-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-16 pb-24 sm:pb-32"
        >
          <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-5">
              <div className="lg:sticky lg:top-28">
                <Eyebrow>Para quem constrói e para quem avalia</Eyebrow>
                <h2 className="text-4xl sm:text-5xl leading-[1.05] text-[var(--agora-ink)]">
                  Feito para valorizar o que você constrói na universidade
                </h2>
                <p className="mt-5 max-w-md text-base leading-relaxed text-[var(--agora-muted)]">
                  Estrutura pensada para alunos documentarem melhor e professores avaliarem com
                  clareza.
                </p>
              </div>
            </div>

            <ol className="lg:col-span-7 lg:pt-3">
              {homeFeatures.map((feature, index) => {
                const Icon = feature.icon;
                return (
                  <li
                    key={feature.title}
                    className="group grid grid-cols-[2rem_1fr] gap-x-4 border-t border-[var(--agora-border)] py-8 first:border-t-0 first:pt-0"
                  >
                    <span className="font-[family-name:var(--font-display)] text-sm tabular-nums text-[var(--agora-muted)] pt-1.5">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <div>
                      <h3 className="flex items-center gap-3 text-2xl text-[var(--agora-ink)]">
                        {feature.title}
                        <Icon
                          size={18}
                          className="text-[var(--agora-accent)] opacity-70 transition-transform duration-200 ease-out group-hover:-translate-y-0.5"
                          aria-hidden="true"
                        />
                      </h3>
                      <p className="mt-2 max-w-lg text-[15px] leading-relaxed text-[var(--agora-muted)]">
                        {feature.desc}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* Projetos em destaque: o primeiro ocupa mais espaço, os demais acompanham */}
        <section id="projetos" className="bg-[var(--agora-panel)] py-24 sm:py-32">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-14 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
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
                  className={`group flex flex-col ${
                    index === 0 ? 'lg:col-span-4 lg:row-span-2' : 'lg:col-span-2'
                  } ${index === 0 ? 'sm:col-span-2' : ''}`}
                >
                  <div
                    className={`overflow-hidden rounded-2xl bg-slate-100 shadow-sm ${
                      index === 0 ? 'aspect-[16/9]' : 'aspect-[4/3]'
                    }`}
                  >
                    <img
                      src={project.imageUrl}
                      alt={project.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.03]"
                    />
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-[var(--agora-accent)]">
                      {project.category}
                    </span>
                    <span className="inline-flex items-center gap-1 text-sm font-semibold tabular-nums text-[var(--agora-ink)]">
                      <Star size={14} className="fill-amber-400 text-amber-400" aria-hidden="true" />
                      {project.averageGrade.toFixed(1)}
                    </span>
                  </div>

                  <h3
                    className={`mt-2 leading-snug text-[var(--agora-ink)] transition-colors group-hover:text-[var(--agora-accent)] ${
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

        {/* Como funciona: etapas numeradas ligadas por uma linha, sem caixas */}
        <section
          id="como-funciona"
          className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-24 sm:py-32"
        >
          <div className="mb-16 max-w-2xl">
            <Eyebrow>Em três etapas</Eyebrow>
            <h2 className="text-4xl sm:text-5xl leading-[1.05]">Como funciona</h2>
            <p className="mt-4 max-w-md text-base text-[var(--agora-muted)]">
              Do envio do trabalho ao feedback dos professores, sem burocracia no meio.
            </p>
          </div>

          <ol className="grid gap-12 md:grid-cols-3 md:gap-10">
            {homeSteps.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.step} className="relative border-t-2 border-[var(--agora-ink)] pt-6">
                  <div className="flex items-start justify-between">
                    <span
                      className="font-[family-name:var(--font-display)] text-6xl font-semibold leading-none tracking-tight tabular-nums text-[var(--agora-accent)]/25"
                      aria-hidden="true"
                    >
                      {item.step}
                    </span>
                    <Icon size={20} className="mt-1 text-[var(--agora-accent)]" aria-hidden="true" />
                  </div>
                  <h3 className="mt-8 text-2xl text-[var(--agora-ink)]">{item.title}</h3>
                  <p className="mt-3 max-w-sm text-[15px] leading-relaxed text-[var(--agora-muted)]">
                    {item.desc}
                  </p>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Sobre: citação editorial alinhada à esquerda */}
        <section id="sobre" className="bg-[var(--agora-panel)] py-24 sm:py-32">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
            <div className="lg:col-span-3">
              <Eyebrow>Sobre o Ágora</Eyebrow>
            </div>
            <blockquote className="lg:col-span-9">
              <p className="font-[family-name:var(--font-display)] text-3xl font-medium leading-[1.2] tracking-tight text-[var(--agora-ink)] sm:text-4xl lg:text-5xl">
                Nossa missão é facilitar o acesso a feedback qualificado, promovendo a evolução
                contínua dos projetos universitários.
              </p>
            </blockquote>
          </div>
        </section>

        {/* CTA final */}
        <section className="bg-[var(--agora-panel)] pb-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="relative flex flex-col items-start justify-between gap-8 overflow-hidden rounded-3xl bg-[#13201a] px-6 py-12 text-white shadow-xl sm:px-12 sm:py-16 lg:flex-row lg:items-center">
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

      <footer className="bg-[#0e1812] py-10 text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <AgoraLogo size="md" className="text-white" />
          <p className="text-xs text-slate-500">
            © {new Date().getFullYear()} Ágora — Plataforma Acadêmica de Projetos.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;
