const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3301';

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error ?? 'Erro desconhecido');
  }

  return res.json();
}

export const get  = <T>(path: string) => apiFetch<T>(path);
export const post = <T>(path: string, body: unknown) =>
  apiFetch<T>(path, { method: 'POST', body: JSON.stringify(body) });
export const patch = <T>(path: string, body: unknown) =>
  apiFetch<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
export const del  = <T>(path: string) => apiFetch<T>(path, { method: 'DELETE' });

// Upload de arquivo (multipart)
export async function uploadFile(path: string, formData: FormData) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    credentials: 'include',
    body: formData, // sem Content-Type — browser define boundary automaticamente
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error ?? 'Erro no upload');
  }
  return res.json();
}

export function formatBRL(v: number | string) {
  return Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function mascaraCPF(cpf: string) {
  if (!cpf) return '';
  return cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '***.$2.$3-**');
}

export function cpfCompleto(cpf: string) {
  if (!cpf) return '';
  return cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}
