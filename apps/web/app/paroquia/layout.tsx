'use client';
import Sidebar from '../../components/shared/Sidebar';
import { getSession } from '../../lib/session';
import { LayoutDashboard, Users, Send, BarChart2, Settings } from 'lucide-react';

const NAV = [
  { href: '/paroquia/dashboard',     label: 'Dashboard',      icon: <LayoutDashboard size={16} /> },
  { href: '/paroquia/fieis',         label: 'Fiéis',          icon: <Users size={16} /> },
  { href: '/paroquia/disparos',      label: 'Disparos',       icon: <Send size={16} /> },
  { href: '/paroquia/relatorio',     label: 'Relatório',      icon: <BarChart2 size={16} /> },
  { href: '/paroquia/configuracoes', label: 'Configurações',  icon: <Settings size={16} /> },
];

export default function ParoquiaLayout({ children }: { children: React.ReactNode }) {
  const session = getSession();
  return (
    <div className="flex min-h-screen">
      <Sidebar
        titulo="Secretaria Paroquial"
        subtitulo={session?.paroquia_nome}
        navItems={NAV}
      />
      <main className="ml-60 flex-1 p-8 max-w-6xl">{children}</main>
    </div>
  );
}
