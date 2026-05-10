import Sidebar from '../../components/shared/Sidebar';
import { LayoutDashboard, Church, ArrowRightLeft, Settings, Smartphone } from 'lucide-react';

const NAV = [
  { href: '/admin/dashboard',     label: 'Dashboard',       icon: <LayoutDashboard size={16} /> },
  { href: '/admin/paroquias',     label: 'Paróquias',       icon: <Church size={16} /> },
  { href: '/admin/repasses',      label: 'Repasses',        icon: <ArrowRightLeft size={16} /> },
  { href: '/admin/instancias',    label: 'WhatsApp',        icon: <Smartphone size={16} /> },
  { href: '/admin/configuracoes', label: 'Configurações',   icon: <Settings size={16} /> },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar titulo="Administrador" navItems={NAV} />
      <main className="ml-60 flex-1 p-8 max-w-6xl">{children}</main>
    </div>
  );
}
