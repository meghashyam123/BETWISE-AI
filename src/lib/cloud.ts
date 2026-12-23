import { HAS_BACKEND } from '@/config';
export interface User { id: string; name: string; email: string; provider: string; admin: boolean }
export class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
/** Same-origin JSON calls. The custom header makes cross-site form posts fail. */
export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  if (!HAS_BACKEND) throw new ApiError(0, 'This is a static preview without a server.');
  const { json, headers, ...rest } = init;
  let r: Response;
  try { r = await fetch(path, { ...rest, body: json === undefined ? rest.body : JSON.stringify(json), headers: { 'x-betwise': '1', ...(json === undefined ? {} : { 'content-type': 'application/json' }), ...(headers as Record<string, string>) }, signal: AbortSignal.timeout(20000) }); } catch { throw new ApiError(0, navigator.onLine ? 'The cloud service is not reachable.' : 'You are offline.'); }
  const ct = r.headers.get('content-type') ?? '';
  if (!r.ok) { const b = ct.includes('json') ? ((await r.json().catch(() => ({}))) as { message?: string }) : {}; throw new ApiError(r.status, b.message ?? 'The request failed.'); }
  return (ct.includes('json') ? await r.json() : undefined) as T;
}
export const me = () => api<{ user: User | null; providers: string[] }>('/api/me').catch(() => ({ user: null, providers: [] as string[] }));
export interface CloudBackup { id: string; name: string; size: number; updatedAt: number }
