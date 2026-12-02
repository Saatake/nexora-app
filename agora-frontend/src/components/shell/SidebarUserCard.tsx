import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { useAuth } from '../../contexts/useAuth';

type Props = {
  onSelect?: () => void;
  collapsed?: boolean;
};

const SidebarUserCard = ({ onSelect, collapsed = false }: Props) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isProfileActive = pathname === '/profile';
  const initial = user?.name?.trim()?.charAt(0).toUpperCase() ?? 'A';

  return (
    <button
      type="button"
      onClick={() => {
        onSelect?.();
        navigate('/profile');
      }}
      className={`group w-full flex items-center gap-2.5 p-1.5 mt-2 rounded-xl border text-left transition-colors duration-150 shadow-sm overflow-hidden whitespace-nowrap ${
        isProfileActive
          ? 'border-white/25 bg-white/12'
          : 'border-white/10 bg-white/5 hover:bg-white/10 hover:border-white/20'
      }`}
      title={collapsed ? `${user?.name ?? 'Ágora'} — Abrir meu perfil` : 'Abrir meu perfil'}
    >
      {user?.photoUrl ? (
        <img
          src={user.photoUrl}
          alt={user.name}
          className="h-9 w-9 rounded-full object-cover border border-white/20 flex-shrink-0"
        />
      ) : (
        <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#0a5c2f] to-[#063b1e] flex items-center justify-center text-sm font-bold text-white shadow-inner flex-shrink-0 border border-white/15">
          {initial}
        </div>
      )}

      <div
        className={`w-[168px] flex-shrink-0 flex items-center gap-2 transition-opacity duration-150 ease-[cubic-bezier(0.2,0,0,1)] ${
          collapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <div className="min-w-0 flex-1 whitespace-normal">
          <p className="text-[13px] font-semibold text-white leading-snug break-words transition-colors">
            {user?.name ?? 'Ágora'}
          </p>
          <p className="text-[11px] text-white/60 leading-tight mt-0.5 break-words group-hover:text-white/80 transition-colors">
            {user?.course ?? 'Sem curso'}
          </p>
        </div>

        <ChevronRight
          size={16}
          className={`flex-shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 ${
            isProfileActive ? 'text-white' : 'text-white/30 group-hover:text-white/80'
          }`}
        />
      </div>
    </button>
  );
};

export default SidebarUserCard;
