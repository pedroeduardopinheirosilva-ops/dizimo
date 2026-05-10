'use client';

export interface SessionUser {
  role: 'plataforma_admin' | 'secretaria' | 'paroquia_admin';
  nome: string;
  paroquia_id?: number;
  paroquia_nome?: string;
}

const KEY = 'dizimo_session';

export function saveSession(user: SessionUser) {
  if (typeof window !== 'undefined') {
    localStorage.setItem(KEY, JSON.stringify(user));
  }
}

export function getSession(): SessionUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearSession() {
  if (typeof window !== 'undefined') localStorage.removeItem(KEY);
}
