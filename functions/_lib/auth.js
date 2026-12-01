// Autenticação delegada no byNuno Hub — igual às outras apps byNuno.
import { ensureSchema } from './db.js';

export async function getAuthUser(request, env) {
  const cookieHeader = request.headers.get('Cookie') || '';
  if (!cookieHeader.includes('session_id')) return null;

  let hubUser;
  try {
    const r = await fetch('https://bynuno.com/api/auth/me', {
      headers: { Cookie: cookieHeader },
    });
    if (!r.ok) return null;
    hubUser = await r.json();
  } catch {
    return null;
  }

  await ensureSchema(env.DB);

  const now = new Date().toISOString();
  let user = await env.DB.prepare('SELECT * FROM users WHERE email = ?')
    .bind(hubUser.email).first();

  if (!user) {
    await env.DB.prepare(
      'INSERT INTO users (id, email, name, avatar_url, created_date, updated_date) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(hubUser.id, hubUser.email, hubUser.name, hubUser.avatar_url, now, now).run();
    user = { id: hubUser.id };
  } else if (user.name !== hubUser.name || user.avatar_url !== hubUser.avatar_url) {
    await env.DB.prepare('UPDATE users SET name=?, avatar_url=?, updated_date=? WHERE id=?')
      .bind(hubUser.name, hubUser.avatar_url, now, user.id).run();
  }

  return { id: user.id, email: hubUser.email, name: hubUser.name, avatar_url: hubUser.avatar_url };
}

export function json(data, status = 200) {
  return Response.json(data, { status });
}

export function unauthorized(msg = 'Não autenticado') {
  return json({ error: msg }, 401);
}

export function notFound(msg = 'Não encontrado') {
  return json({ error: msg }, 404);
}

export function badRequest(msg) {
  return json({ error: msg }, 400);
}

// Envolve um handler: garante sessão e esquema, e converte exceções em 500 com
// mensagem legível (em vez de uma página de erro do Cloudflare).
export function withUser(handler) {
  return async (ctx) => {
    try {
      const user = await getAuthUser(ctx.request, ctx.env);
      if (!user) return unauthorized();
      return await handler({ ...ctx, user });
    } catch (err) {
      return json({ error: err?.message || 'Erro inesperado' }, 500);
    }
  };
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}
