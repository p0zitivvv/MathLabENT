import type { VercelRequest, VercelResponse } from '@vercel/node';
import { json } from './http.js';

export type ApiRouteHandler = (
  req: VercelRequest,
  res: VercelResponse
) => Promise<void> | void;

function getPathname(req: VercelRequest): string {
  const rawUrl = typeof req.url === 'string' && req.url ? req.url : '/';
  try {
    return new URL(rawUrl, 'http://localhost').pathname;
  } catch {
    return rawUrl.split('?')[0] || '/';
  }
}

export function resolveRoutePath(req: VercelRequest, basePath: string): string {
  const base = basePath.replace(/\/+$/, '');
  const pathname = getPathname(req).replace(/\/+$/, '');

  if (pathname === base) return '';
  if (pathname.startsWith(`${base}/`)) return pathname.slice(base.length + 1);
  return '';
}

export function createApiRouter(
  basePath: string,
  routes: Record<string, ApiRouteHandler>
): ApiRouteHandler {
  return async (req, res) => {
    const route = resolveRoutePath(req, basePath);
    const routeHandler = routes[route];

    if (!routeHandler) {
      json(res, 404, { error: 'NOT_FOUND', message: 'Маршрут не найден.' });
      return;
    }

    await routeHandler(req, res);
  };
}
