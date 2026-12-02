import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';
import AgoraLogo from '@/components/AgoraLogo';
import { homeNavLinks } from '../constants/homeContent';

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Progresso (0..1) do fundo do header conforme o scroll sobre o hero. */
const getHeaderProgress = () => {
  if (window.matchMedia('(max-width: 767px)').matches) {
    // Mobile: hero estático de 100svh.
    const start = Math.max(10, window.innerHeight * 0.12);
    const end = Math.max(80, window.innerHeight * 0.65);
    return clamp01((window.scrollY - start) / (end - start));
  }
  // Desktop: o hero tem 320vh (220vh rolável); o header ganha cor na reta final (72% -> 96%).
  const scrollable = Math.max(1, window.innerHeight * 2.2);
  const start = scrollable * 0.72;
  const end = scrollable * 0.96;
  return clamp01((window.scrollY - start) / (end - start));
};

const HomeHeader = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const menuOpenRef = useRef(false);

  const applyStyle = useCallback((progress: number) => {
    const header = headerRef.current;
    if (!header) return;
    const effective = menuOpenRef.current ? 1 : progress;
    header.style.backgroundColor = `rgba(23, 30, 27, ${(effective * 0.96).toFixed(3)})`;
    header.style.borderBottomColor = `rgba(255, 255, 255, ${(effective * 0.1).toFixed(3)})`;
    header.style.boxShadow =
      effective > 0.25 ? `0 1px 3px rgba(0, 0, 0, ${(effective * 0.16).toFixed(3)})` : 'none';
  }, []);

  useEffect(() => {
    let rafId = 0;
    const update = () => {
      rafId = 0;
      applyStyle(getHeaderProgress());
    };
    // Coalesce eventos de scroll/resize em no máximo uma escrita de estilo por frame.
    const schedule = () => {
      if (rafId === 0) rafId = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      if (rafId !== 0) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [applyStyle]);

  const toggleMenu = () => {
    const next = !menuOpen;
    menuOpenRef.current = next;
    setMenuOpen(next);
    applyStyle(getHeaderProgress());
  };

  const closeMenu = () => {
    menuOpenRef.current = false;
    setMenuOpen(false);
    applyStyle(getHeaderProgress());
  };

  return (
    <header
      ref={headerRef}
      className="fixed top-0 inset-x-0 z-50 border-b transition-shadow duration-200 ease-out"
      style={{
        backgroundColor: 'rgba(23, 30, 27, 0)',
        borderBottomColor: 'rgba(255, 255, 255, 0)',
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between">
        <Link to="/" className="focus:outline-none">
          <AgoraLogo size="md" className="text-white" />
        </Link>

        <nav className="hidden md:flex items-center gap-8">
          {homeNavLinks.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-slate-300 hover:text-white transition-colors"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          <Link
            to="/login"
            className="px-4 py-2 text-sm font-semibold text-slate-200 hover:text-white rounded-xl hover:bg-white/10 transition-colors"
          >
            Entrar
          </Link>
          <Link
            to="/register"
            className="inline-flex items-center gap-2 bg-[#34a96c] hover:bg-[#2b9560] text-[#052e16] px-5 py-2.5 rounded-xl text-sm font-bold transition-colors"
          >
            Criar conta
            <ArrowRight size={15} />
          </Link>
        </div>

        <button
          type="button"
          onClick={toggleMenu}
          className="md:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          aria-label={menuOpen ? 'Fechar menu' : 'Abrir menu'}
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {menuOpen && (
        <div className="md:hidden border-t border-white/10 bg-[#13201a] px-4 py-4 space-y-3 shadow-xl">
          <div className="flex flex-col space-y-1">
            {homeNavLinks.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={closeMenu}
                className="px-3 py-2.5 rounded-lg text-sm font-medium text-slate-200 hover:bg-white/10 hover:text-white"
              >
                {item.label}
              </a>
            ))}
          </div>
          <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
            <Link
              to="/login"
              onClick={closeMenu}
              className="w-full py-2.5 text-center text-sm font-semibold text-white border border-white/15 rounded-xl hover:bg-white/10"
            >
              Entrar
            </Link>
            <Link
              to="/register"
              onClick={closeMenu}
              className="w-full py-2.5 text-center text-sm font-bold text-[#052e16] bg-[#34a96c] rounded-xl hover:bg-[#2b9560]"
            >
              Criar conta
            </Link>
          </div>
        </div>
      )}
    </header>
  );
};

export default HomeHeader;
