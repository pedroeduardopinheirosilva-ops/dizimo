'use client';
import { useState } from 'react';
import { post } from '../../../lib/api';
import { saveSession } from '../../../lib/session';

export default function AdminLogin() {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro('');
    setLoading(true);
    try {
      const res = await post<{ ok: boolean; nome: string }>('/auth/admin/login', { email, senha });
      saveSession({ role: 'plataforma_admin', nome: res.nome });
      window.location.href = '/admin/dashboard';
    } catch (err: any) {
      setErro(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex">
      {/* Left panel — decorative */}
      <div className="hidden lg:flex w-[45%] bg-primary-900 flex-col justify-between p-12 relative overflow-hidden">
        {/* Background texture */}
        <div className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: `radial-gradient(circle at 25% 25%, white 1px, transparent 1px),
              radial-gradient(circle at 75% 75%, white 1px, transparent 1px)`,
            backgroundSize: '48px 48px',
          }} />
        {/* Large decorative cross */}
        <div className="absolute right-[-60px] top-1/2 -translate-y-1/2 opacity-[0.06]">
          <svg width="320" height="380" viewBox="0 0 14 16" fill="none">
            <rect x="5.5" y="0" width="3" height="16" rx="1.5" fill="white"/>
            <rect x="0" y="4" width="14" height="3" rx="1.5" fill="white"/>
          </svg>
        </div>

        {/* Content */}
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: 'rgba(201,146,76,0.20)', border: '1px solid rgba(201,146,76,0.40)' }}>
              <svg width="16" height="18" viewBox="0 0 14 16" fill="none">
                <rect x="5.5" y="0" width="3" height="16" rx="1.5" fill="#c9924c"/>
                <rect x="0" y="4" width="14" height="3" rx="1.5" fill="#c9924c"/>
              </svg>
            </div>
            <span className="text-white font-semibold text-lg tracking-wide">DizimoFácil</span>
          </div>
        </div>

        <div className="relative z-10">
          <h2 className="text-white/90 leading-snug mb-4"
            style={{ fontFamily: 'var(--font-display, Georgia, serif)', fontSize: '2rem', fontWeight: 500 }}>
            Plataforma de gestão do dízimo paroquial
          </h2>
          <p className="text-white/40 text-sm leading-relaxed">
            Painel administrativo para gerenciamento de paróquias, repasses e configurações da plataforma.
          </p>
        </div>

        <div className="relative z-10">
          <p className="text-white/25 text-xs">
            © {new Date().getFullYear()} DizimoFácil. Todos os direitos reservados.
          </p>
        </div>
      </div>

      {/* Right panel — form */}
      <div className="flex-1 flex items-center justify-center p-8 bg-stone-50">
        <div className="w-full max-w-sm">
          {/* Mobile logo */}
          <div className="flex items-center gap-2 mb-8 lg:hidden">
            <svg width="14" height="16" viewBox="0 0 14 16" fill="none">
              <rect x="5.5" y="0" width="3" height="16" rx="1.5" fill="#0d1e4a"/>
              <rect x="0" y="4" width="14" height="3" rx="1.5" fill="#0d1e4a"/>
            </svg>
            <span className="font-semibold text-primary-900">DizimoFácil</span>
          </div>

          <div className="mb-8">
            <h1 className="text-primary-900 leading-tight"
              style={{ fontFamily: 'var(--font-display, Georgia, serif)', fontSize: '1.875rem', fontWeight: 500 }}>
              Acesso administrativo
            </h1>
            <p className="text-stone-500 text-sm mt-1.5">
              Entre com suas credenciais de administrador
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="label">E-mail</label>
              <input
                className="input"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="admin@dizimofacil.com.br"
                required
                autoFocus
              />
            </div>
            <div>
              <label className="label">Senha</label>
              <input
                className="input"
                type="password"
                value={senha}
                onChange={e => setSenha(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>

            {erro && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200/80 text-red-700 text-sm">
                <span className="mt-0.5 flex-shrink-0">⚠</span>
                <span>{erro}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn-primary w-full justify-center py-3 text-sm mt-2"
              disabled={loading}>
              {loading ? (
                <span className="flex items-center gap-2">
                  <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                  </svg>
                  Entrando...
                </span>
              ) : 'Entrar'}
            </button>
          </form>

          <p className="text-center text-xs text-stone-400 mt-8">
            Acesso restrito à equipe administrativa
          </p>
        </div>
      </div>
    </div>
  );
}
