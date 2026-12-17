import { BadRequestException, ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomBytes } from 'node:crypto';
import { InferSchemaType, Model } from 'mongoose';
import { UserSchema, ShopSchema } from '../user/user.schema';
import { SessionSchema } from './auth.schema';
import { hashPassword, verifyPassword } from './password';

export const SESSION_COOKIE = 'dacn2_session';
export const SESSION_SECONDS = 8 * 60 * 60;
export type Identity = { id: string; displayName: string; roles: string[] };
export function objectBody(body: unknown, keys: string[]): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => !keys.includes(k))) throw new BadRequestException('Dữ liệu không hợp lệ.');
  return body as Record<string, unknown>;
}
export function credentials(body: unknown, register = false) {
  const value = objectBody(body, register ? ['email', 'password', 'displayName'] : ['email', 'password']);
  if (typeof value.email !== 'string' || value.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email.trim())) throw new BadRequestException('Email không hợp lệ.');
  if (typeof value.password !== 'string' || value.password.length < (register ? 10 : 1) || value.password.length > 128) throw new BadRequestException('Mật khẩu đăng ký cần 10–128 ký tự.');
  if (register && (typeof value.displayName !== 'string' || !value.displayName.trim() || value.displayName.trim().length > 120)) throw new BadRequestException('Tên hiển thị cần 1–120 ký tự.');
  return { email: value.email.trim().toLowerCase(), password: value.password, displayName: register ? (value.displayName as string).trim() : undefined };
}
export function sessionToken(cookie?: string) {
  if (typeof cookie !== 'string') return undefined;
  const token = cookie?.split(';').map(s => s.trim()).find(s => s.startsWith(`${SESSION_COOKIE}=`))?.slice(SESSION_COOKIE.length + 1);
  return token && /^[A-Za-z0-9_-]{43}$/.test(token) ? token : undefined;
}
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
export function sessionCookie(token: string, maxAge = SESSION_SECONDS) {
  return `${SESSION_COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
}

@Injectable()
export class AuthService {
  private readonly dummyHash = hashPassword(randomBytes(32).toString('hex'));
  constructor(
    @InjectModel('User') private readonly users: Model<InferSchemaType<typeof UserSchema>>,
    @InjectModel('Session') private readonly sessions: Model<InferSchemaType<typeof SessionSchema>>,
    @InjectModel('Shop') private readonly shops: Model<InferSchemaType<typeof ShopSchema>>,
  ) {}

  async register(body: unknown) {
    const args = credentials(body, true);
    try {
      const user = await this.users.create({ email: args.email, displayName: args.displayName,
        passwordHash: await hashPassword(args.password), roles: ['buyer'], status: 'active' });
      return { id: String(user._id), displayName: user.displayName, roles: [...user.roles] };
    } catch (error) {
      if ((error as { code?: number }).code === 11000) throw new ConflictException('Email đã được sử dụng.');
      throw error;
    }
  }
  async login(body: unknown) {
    const args = credentials(body);
    const user = await this.users.findOne({ email: args.email }).select('+passwordHash').lean();
    const valid = await verifyPassword(args.password, user?.passwordHash ?? await this.dummyHash);
    if (!user || !valid || user.status !== 'active') throw new UnauthorizedException('Email hoặc mật khẩu không đúng.');
    const token = randomBytes(32).toString('base64url');
    await this.sessions.create({ userId: user._id, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + SESSION_SECONDS * 1000) });
    return { token, user: { id: String(user._id), displayName: user.displayName, roles: [...user.roles] } };
  }
  async identity(cookie?: string): Promise<Identity> {
    const token = sessionToken(cookie);
    if (!token) throw new UnauthorizedException('Bạn cần đăng nhập.');
    const session = await this.sessions.findOne({ tokenHash: tokenHash(token), expiresAt: { $gt: new Date() } }).lean();
    const user = session && await this.users.findOne({ _id: session.userId, status: 'active' }).select('displayName roles').lean();
    if (!user) throw new UnauthorizedException('Phiên hết hạn hoặc tài khoản không còn hoạt động.');
    return { id: String(user._id), displayName: user.displayName, roles: [...user.roles] };
  }
  async logout(cookie?: string) {
    const token = sessionToken(cookie);
    if (token) await this.sessions.deleteOne({ tokenHash: tokenHash(token) });
  }
  async ownedShop(user: Identity) {
    if (!user.roles.includes('seller')) throw new ForbiddenException('Chức năng dành cho chủ shop.');
    const shop = await this.shops.findOne({ ownerId: user.id, status: 'active' }).select('name slug').lean();
    if (!shop) throw new ForbiddenException('Không có shop đang hoạt động.');
    return shop;
  }
  async createShop(user: Identity, body: unknown) {
    const args = objectBody(body, ['name', 'slug']);
    if (typeof args.name !== 'string' || !args.name.trim() || args.name.trim().length > 160 ||
      typeof args.slug !== 'string' || args.slug.length > 180 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(args.slug)) throw new BadRequestException('Tên shop hoặc slug không hợp lệ.');
    // Retry can repair role assignment if a previous request stopped between writes.
    const existing = await this.shops.findOne({ ownerId: user.id });
    if (existing && (existing.status !== 'active' || existing.slug !== args.slug)) throw new ConflictException('Tài khoản đã có shop.');
    let shop = existing;
    if (!shop) {
      try { shop = await this.shops.create({ ownerId: user.id, name: args.name.trim(), slug: args.slug, status: 'active' }); }
      catch (error) { if ((error as { code?: number }).code === 11000) throw new ConflictException('Slug hoặc tài khoản đã có shop.'); throw error; }
    }
    await this.users.updateOne({ _id: user.id, status: 'active' }, { $addToSet: { roles: 'seller' } });
    return { id: String(shop._id), name: shop.name, slug: shop.slug };
  }
}
