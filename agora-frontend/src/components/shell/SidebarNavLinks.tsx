import { NavLink } from 'react-router-dom';
import {
  BriefcaseBusiness,
  Compass,
  FolderKanban,
  LayoutGrid,
  Trophy,
  type LucideIcon,
} from 'lucide-react';

type NavItem = { label: string; icon: LucideIcon; to: string };

const baseItems: NavItem[] = [
  { label: 'Dashboard', icon: LayoutGrid, to: '/dashboard' },
  { label: 'Meus projetos', icon: FolderKanban, to: '/projects' },
  { label: 'Explorar projetos', icon: Compass, to: '/explore' },
  { label: 'Ranking', icon: Trophy, to: '/ranking' },
];

const portfolioItem: NavItem = { label: 'Meu portfólio', icon: BriefcaseBusiness, to: '/portfolio/edit' };

type Props = {
  hasAiAccess?: boolean;
  onNavigate?: () => void;
  collapsed?: boolean;
};

const SidebarNavLinks = ({ hasAiAccess = false, onNavigate, collapsed = false }: Props) => {
  const items = hasAiAccess ? [...baseItems, portfolioItem] : baseItems;

  return (
    <>
      {items.map(({ label, icon: Icon, to }) => (
        <NavLink
          key={label}
          to={to}
          onClick={onNavigate}
          title={collapsed ? label : undefined}
          className={({ isActive }) =>
            `flex items-center gap-3 px-3.5 py-3 text-sm font-medium rounded-lg whitespace-nowrap overflow-hidden transition-colors duration-150 ${
              isActive ? 'bg-[#0a5c2f] text-white' : 'text-white/65 hover:text-white hover:bg-white/10'
            }`
          }
        >
          <Icon size={18} className="flex-shrink-0" />
          <span
            className={`transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${
              collapsed ? 'opacity-0 -translate-x-1 pointer-events-none' : 'opacity-100 translate-x-0'
            }`}
          >
            {label}
          </span>
        </NavLink>
      ))}
    </>
  );
};

export default SidebarNavLinks;
