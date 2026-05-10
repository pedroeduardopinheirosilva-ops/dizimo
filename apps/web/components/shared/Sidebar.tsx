'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { post } from '../../lib/api';
import { clearSession } from '../../lib/session';

export interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

interface SidebarProps {
  titulo: string;
  subtitulo?: string;
  navItems: NavItem[];
}

export default function Sidebar({ titulo, subtitulo, navItems }: SidebarProps) {
  const pathname = usePathname();

  async function handleLogout() {
    await post('/auth/logout', {}).catch(() => {});
    clearSession();
    window.location.href = pathname.startsWith('/admin') ? '/admin/login' : '/paroquia/login';
  }

  return (
    <aside className="fixed left-0 top-0 h-full w-60 bg-primary-900 flex flex-col text-white select-none">
      {/* Brand */}
      <div className="px-5 pt-6 pb-5 border-b border-white/10">
        <div className="flex items-center gap-3 mb-1">
          {/* Cross icon */}
          <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: 'rgba(201,146,76,0.18)', border: '1px solid rgba(201,146,76,0.35)' }}>
            <svg width="14" height="16" viewBox="0 0 14 16" fill="none">
              <rect x="5.5" y="0" width="3" height="16" rx="1.5" fill="#c9924c"/>
              <rect x="0" y="4" width="14" height="3" rx="1.5" fill="#c9924c"/>
            </svg>
          </div>
          <div>
            <p className="text-sm font-semibold tracking-wide leading-tight">DizimoFácil</p>
            <p className="text-[11px] text-white/45 leading-tight mt-0.5">{titulo}</p>
          </div>
        </div>
        {subtitulo && (
          <div className="mt-3 px-2.5 py-1.5 rounded-lg" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <p className="text-[11px] text-white/55 truncate leading-tight">{subtitulo}</p>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {navItems.map(item => {
          const active = pathname === item.href || pathname.startsWith(item.href + '/');
          return (
            <Link key={item.href} href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all group
                ${active
                  ? 'font-medium'
                  : 'text-white/55 hover:text-white/80'
                }`}
              style={active ? { background: 'rgba(255,255,255,0.10)', color: 'white' } : {}}>
              <span className={`w-[18px] h-[18px] flex-shrink-0 transition-opacity ${active ? 'opacity-100' : 'opacity-50 group-hover:opacity-70'}`}>
                {item.icon}
              </span>
              <span className="flex-1">{item.label}</span>
              {active && (
                <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: '#c9924c' }} />
              )}
            </Link>
          );
        })}
      </nav>

      {/* Logout */}
      <div className="px-3 pb-5 pt-3 border-t border-white/10">
        <button onClick={handleLogout}
          className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-white/40 hover:text-white/65 hover:bg-white/5 transition-all w-full">
          <LogOut size={16} />
          <span>Sair da conta</span>
        </button>
      </div>
    </aside>
  );
}
