import { NextRequest, NextResponse } from 'next/server';

function decodeJwtPayload(token: string) {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(Buffer.from(base64, 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get('dizimo_token')?.value;
  const payload = token ? decodeJwtPayload(token) : null;
  const isExpired = payload ? payload.exp * 1000 < Date.now() : true;

  // Rotas /admin/** (exceto /admin/login)
  if (pathname.startsWith('/admin') && !pathname.startsWith('/admin/login')) {
    if (!payload || isExpired || payload.role !== 'plataforma_admin') {
      return NextResponse.redirect(new URL('/admin/login', request.url));
    }
  }

  // Rotas /paroquia/** (exceto /paroquia/login)
  if (pathname.startsWith('/paroquia') && !pathname.startsWith('/paroquia/login')) {
    if (!payload || isExpired || (payload.role !== 'secretaria' && payload.role !== 'paroquia_admin')) {
      return NextResponse.redirect(new URL('/paroquia/login', request.url));
    }
  }

  // Redireciona logins já autenticados
  if (pathname === '/admin/login' && payload && !isExpired && payload.role === 'plataforma_admin') {
    return NextResponse.redirect(new URL('/admin/dashboard', request.url));
  }
  if (pathname === '/paroquia/login' && payload && !isExpired &&
      (payload.role === 'secretaria' || payload.role === 'paroquia_admin')) {
    return NextResponse.redirect(new URL('/paroquia/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin/:path*', '/paroquia/:path*'],
};
