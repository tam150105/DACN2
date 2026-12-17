import { CanActivate, ExecutionContext, Injectable, UnauthorizedException, ForbiddenException, HttpException } from '@nestjs/common';
import { AuthService, Identity } from './auth.service';

export type AuthRequest = { headers: Record<string, string | string[] | undefined>; method: string; ip?: string; user: Identity };

// Require JSON writes and same-origin browser requests. Non-browser API clients may omit Origin.
export function checkWriteRequest(request: AuthRequest) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return;
  const origin = request.headers.origin;
  if (request.headers['sec-fetch-site'] === 'cross-site') throw new ForbiddenException('Yêu cầu khác nguồn bị từ chối.');
  if (origin !== undefined) {
    const configured = process.env.AUTH_ALLOWED_ORIGINS?.split(',').map(x => x.trim()).filter(Boolean);
    const defaults = process.env.NODE_ENV === 'production' ? [] : ['http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:3000', 'http://localhost:3000'];
    if (typeof origin !== 'string' || !(configured ?? defaults).includes(origin)) throw new ForbiddenException('Nguồn yêu cầu không được phép.');
  }
  if (typeof request.headers['content-type'] !== 'string' || !/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'])) throw new ForbiddenException('Yêu cầu cần application/json.');
}
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}
  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    checkWriteRequest(request);
    const cookie = request.headers.cookie;
    if (cookie !== undefined && typeof cookie !== 'string') throw new UnauthorizedException();
    request.user = await this.auth.identity(cookie);
    return true;
  }
}
@Injectable()
export class AuthAttemptGuard implements CanActivate {
  // Per process limiter for the local MVP. Distributed deployment needs a shared store.
  private readonly attempts = new Map<string, { count: number; reset: number }>();
  canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    checkWriteRequest(request);
    const now = Date.now();
    for (const [key, value] of this.attempts) if (value.reset <= now) this.attempts.delete(key);
    const key = request.ip ?? 'unknown';
    const item = this.attempts.get(key) ?? { count: 0, reset: now + 60_000 };
    if (item.count >= 15 || (!this.attempts.has(key) && this.attempts.size >= 10000)) throw new HttpException('Thử lại sau một phút.', 429);
    item.count++; this.attempts.set(key, item);
    return true;
  }
}
