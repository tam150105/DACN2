import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { UserRole } from '../common/dto/sku-response.dto';
import { hashPassword, verifyPassword } from '../common/security/password.util';
import { IN_MEMORY_SHOPS, IN_MEMORY_USERS } from '../database/in-memory-store';
import {
  ShopDocument,
  ShopModel,
  UserDocument,
  UserModel,
} from '../database/schemas/user-shop.schema';
import { AuthenticatedUser } from './roles.guard';

export interface RegisterDto {
  email: string;
  password: string;
  fullName: string;
  role?: 'BUYER' | 'SELLER';
  shopName?: string;
}

export interface LoginDto {
  email: string;
  password: string;
}

export interface GoogleAuthDto {
  idToken?: string;
  accessToken?: string;
  role?: 'BUYER' | 'SELLER';
  shopName?: string;
  devProfile?: {
    email: string;
    fullName?: string;
    avatarUrl?: string;
  };
}

export interface UpdateProfileDto {
  fullName?: string;
  phone?: string | null;
  gender?: 'MALE' | 'FEMALE' | 'OTHER' | null;
  dateOfBirth?: string | null;
  avatarUrl?: string | null;
}

export interface ChangePasswordDto {
  currentPassword: string;
  newPassword: string;
}

export interface UserAddressInputDto {
  recipientName: string;
  phone: string;
  province: string;
  district?: string;
  ward?: string;
  streetAddress?: string;
  addressLine?: string;
  lat?: number | null;
  lng?: number | null;
  label?: 'HOME' | 'OFFICE' | 'OTHER';
  isDefault?: boolean;
}

export interface UserAddressViewDto {
  recipientName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
  addressLine: string;
  lat: number | null;
  lng: number | null;
  label: 'HOME' | 'OFFICE' | 'OTHER';
  isDefault: boolean;
}

export interface UserProfileResponseDto {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  dateOfBirth: string | null;
  role: UserRole;
  shopId: string | null;
  addresses: UserAddressViewDto[];
  createdAt?: string | null;
}

export interface AuthResponseDto {
  accessToken: string;
  user: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
    shopId: string | null;
  };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    @Optional()
    @InjectModel(UserModel.name)
    private readonly userModel?: Model<UserDocument>,
    @Optional()
    @InjectModel(ShopModel.name)
    private readonly shopModel?: Model<ShopDocument>,
  ) {}

  private signToken(payload: AuthenticatedUser): string {
    return this.jwtService.sign(payload, {
      secret: process.env.JWT_SECRET || 'dacn2-dev-secret-change-in-prod',
      expiresIn: '7d',
    });
  }

  private async findOwnedShopId(userId: string): Promise<string | null> {
    if (this.shopModel) {
      const shop = await this.shopModel.findOne({ ownerId: userId }).lean();
      return shop ? String(shop._id) : null;
    }
    const memShop = IN_MEMORY_SHOPS.find((s) => s.ownerId === userId);
    return memShop ? memShop.id : null;
  }

  async register(dto: RegisterDto): Promise<AuthResponseDto> {
    const email = (dto.email ?? '').trim().toLowerCase();
    const password = dto.password ?? '';
    const fullName = (dto.fullName ?? '').trim();
    const role: UserRole = dto.role === 'SELLER' ? 'SELLER' : 'BUYER';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('Email không hợp lệ.');
    }
    if (password.length < 6) {
      throw new BadRequestException('Mật khẩu phải từ 6 ký tự trở lên.');
    }
    if (!fullName) {
      throw new BadRequestException('Họ tên không được để trống.');
    }
    if ((dto.role as string) === 'ADMIN') {
      throw new ForbiddenException('Không cho phép tự đăng ký tài khoản ADMIN.');
    }

    const userId = randomUUID();
    const passwordHash = hashPassword(password);
    let shopId: string | null = null;

    if (this.userModel) {
      const existing = await this.userModel.findOne({ email }).lean();
      if (existing) {
        throw new ConflictException('Email này đã được đăng ký.');
      }
      await this.userModel.create({
        _id: userId,
        email,
        passwordHash,
        fullName,
        role,
        status: 'ACTIVE',
      });

      if (role === 'SELLER' && this.shopModel) {
        shopId = randomUUID();
        await this.shopModel.create({
          _id: shopId,
          ownerId: userId,
          name: (dto.shopName ?? `Gian hàng của ${fullName}`).trim().slice(0, 120),
          description: null,
          policyAndPromotions: 'Hiện không có chương trình giảm giá đặc biệt.',
          status: 'ACTIVE',
        });
      }
    } else {
      if (IN_MEMORY_USERS.some((u) => u.email === email)) {
        throw new ConflictException('Email này đã được đăng ký.');
      }
      IN_MEMORY_USERS.push({
        id: userId,
        email,
        passwordHash,
        fullName,
        role,
        status: 'ACTIVE',
      });
      if (role === 'SELLER') {
        shopId = randomUUID();
        IN_MEMORY_SHOPS.push({
          id: shopId,
          ownerId: userId,
          name: (dto.shopName ?? `Gian hàng của ${fullName}`).trim().slice(0, 120),
          description: null,
          policyAndPromotions: 'Hiện không có chương trình giảm giá đặc biệt.',
          status: 'ACTIVE',
        });
      }
    }

    const accessToken = this.signToken({ sub: userId, email, fullName, role });
    return {
      accessToken,
      user: { id: userId, email, fullName, role, shopId },
    };
  }

  async login(dto: LoginDto): Promise<AuthResponseDto> {
    const email = (dto.email ?? '').trim().toLowerCase();
    const password = dto.password ?? '';
    if (!email || !password) {
      throw new BadRequestException('Vui lòng nhập đầy đủ email và mật khẩu.');
    }

    let userRecord: {
      id: string;
      email: string;
      passwordHash: string;
      fullName: string;
      role: UserRole;
      status: string;
    } | null = null;

    if (this.userModel) {
      const doc = await this.userModel
        .findOne({ email })
        .select('+passwordHash')
        .lean();
      if (doc) {
        userRecord = {
          id: String(doc._id),
          email: doc.email,
          passwordHash: doc.passwordHash,
          fullName: doc.fullName,
          role: doc.role,
          status: doc.status ?? 'ACTIVE',
        };
      }
    } else {
      const mem = IN_MEMORY_USERS.find((u) => u.email === email);
      if (mem) {
        userRecord = { ...mem };
      }
    }

    if (!userRecord || !verifyPassword(password, userRecord.passwordHash)) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác.');
    }
    if (userRecord.status === 'BANNED') {
      throw new ForbiddenException('Tài khoản này đã bị khóa.');
    }

    const shopId =
      userRecord.role === 'SELLER'
        ? await this.findOwnedShopId(userRecord.id)
        : null;

    const accessToken = this.signToken({
      sub: userRecord.id,
      email: userRecord.email,
      fullName: userRecord.fullName,
      role: userRecord.role,
    });

    return {
      accessToken,
      user: {
        id: userRecord.id,
        email: userRecord.email,
        fullName: userRecord.fullName,
        role: userRecord.role,
        shopId,
      },
    };
  }

  private async resolveGoogleIdentity(dto: GoogleAuthDto): Promise<{
    email: string;
    fullName: string;
    avatarUrl: string | null;
    usedDevFallback: boolean;
  }> {
    const idToken = (dto.idToken ?? '').trim();
    const accessToken = (dto.accessToken ?? '').trim();
    const configuredClientId = (process.env.GOOGLE_CLIENT_ID ?? '').trim();

    if (idToken) {
      let payload: Record<string, unknown> | null = null;
      try {
        const res = await fetch(
          `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
        );
        if (res.ok) {
          payload = (await res.json()) as Record<string, unknown>;
        }
      } catch {
        payload = null;
      }

      const email =
        typeof payload?.email === 'string' ? payload.email.trim().toLowerCase() : '';
      const emailVerified =
        payload?.email_verified === true || payload?.email_verified === 'true';
      const aud = typeof payload?.aud === 'string' ? payload.aud.trim() : '';

      if (
        !payload ||
        !email ||
        !emailVerified ||
        (configuredClientId && aud !== configuredClientId)
      ) {
        throw new UnauthorizedException('Xác thực tài khoản Google không hợp lệ.');
      }

      const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
      const avatarUrl =
        typeof payload.picture === 'string' && payload.picture.trim()
          ? payload.picture.trim()
          : null;

      return {
        email,
        fullName: rawName || email.split('@')[0] || 'Thành viên Zendo',
        avatarUrl,
        usedDevFallback: false,
      };
    }

    if (accessToken) {
      let payload: Record<string, unknown> | null = null;
      try {
        const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (res.ok) {
          payload = (await res.json()) as Record<string, unknown>;
        }
      } catch {
        payload = null;
      }

      const email =
        typeof payload?.email === 'string' ? payload.email.trim().toLowerCase() : '';
      const emailVerified = payload?.email_verified !== false;

      if (!payload || !email || !emailVerified) {
        throw new UnauthorizedException('Xác thực tài khoản Google không hợp lệ.');
      }

      const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
      const avatarUrl =
        typeof payload.picture === 'string' && payload.picture.trim()
          ? payload.picture.trim()
          : null;

      return {
        email,
        fullName: rawName || email.split('@')[0] || 'Thành viên Zendo',
        avatarUrl,
        usedDevFallback: false,
      };
    }

    if (
      dto.devProfile &&
      !configuredClientId &&
      process.env.NODE_ENV !== 'production'
    ) {
      const email = (dto.devProfile.email ?? '').trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new BadRequestException('Email Google không hợp lệ.');
      }
      const rawName = (dto.devProfile.fullName ?? '').trim();
      const avatarUrl = (dto.devProfile.avatarUrl ?? '').trim() || null;
      return {
        email,
        fullName: rawName || email.split('@')[0] || 'Thành viên Zendo',
        avatarUrl,
        usedDevFallback: true,
      };
    }

    throw new UnauthorizedException('Xác thực tài khoản Google không hợp lệ.');
  }

  async loginWithGoogle(dto: GoogleAuthDto): Promise<AuthResponseDto> {
    if ((dto.role as string) === 'ADMIN') {
      throw new ForbiddenException('Không cho phép tự đăng ký tài khoản ADMIN.');
    }

    const identity = await this.resolveGoogleIdentity(dto);
    const requestedRole: UserRole = dto.role === 'SELLER' ? 'SELLER' : 'BUYER';

    let existingUser: {
      id: string;
      email: string;
      fullName: string;
      role: UserRole;
      status: string;
      avatarUrl: string | null;
    } | null = null;

    if (this.userModel) {
      const doc = await this.userModel.findOne({ email: identity.email }).lean();
      if (doc) {
        existingUser = {
          id: String(doc._id),
          email: doc.email,
          fullName: doc.fullName,
          role: doc.role,
          status: doc.status ?? 'ACTIVE',
          avatarUrl: doc.avatarUrl ?? null,
        };
      }
    } else {
      const mem = IN_MEMORY_USERS.find((u) => u.email === identity.email);
      if (mem) {
        existingUser = {
          id: mem.id,
          email: mem.email,
          fullName: mem.fullName,
          role: mem.role,
          status: mem.status ?? 'ACTIVE',
          avatarUrl: mem.avatarUrl ?? null,
        };
      }
    }

    if (existingUser) {
      if (existingUser.status === 'BANNED') {
        throw new ForbiddenException('Tài khoản này đã bị khóa.');
      }
      if (identity.usedDevFallback && existingUser.role === 'ADMIN') {
        throw new ForbiddenException(
          'Không thể đăng nhập tài khoản quản trị qua chế độ thử nghiệm.',
        );
      }
      if (this.userModel && identity.avatarUrl && !existingUser.avatarUrl) {
        await this.userModel.updateOne(
          { _id: existingUser.id },
          { $set: { avatarUrl: identity.avatarUrl } },
        );
      }
      const shopId =
        existingUser.role === 'SELLER'
          ? await this.findOwnedShopId(existingUser.id)
          : null;
      const accessToken = this.signToken({
        sub: existingUser.id,
        email: existingUser.email,
        fullName: existingUser.fullName,
        role: existingUser.role,
      });
      return {
        accessToken,
        user: {
          id: existingUser.id,
          email: existingUser.email,
          fullName: existingUser.fullName,
          role: existingUser.role,
          shopId,
        },
      };
    }

    const userId = randomUUID();
    const passwordHash = hashPassword(randomUUID() + randomUUID());
    let shopId: string | null = null;

    if (this.userModel) {
      await this.userModel.create({
        _id: userId,
        email: identity.email,
        passwordHash,
        fullName: identity.fullName,
        avatarUrl: identity.avatarUrl,
        role: requestedRole,
        status: 'ACTIVE',
      });
      if (requestedRole === 'SELLER' && this.shopModel) {
        shopId = randomUUID();
        await this.shopModel.create({
          _id: shopId,
          ownerId: userId,
          name: (dto.shopName ?? `Gian hàng của ${identity.fullName}`)
            .trim()
            .slice(0, 120),
          description: null,
          policyAndPromotions: 'Hiện không có chương trình giảm giá đặc biệt.',
          status: 'ACTIVE',
        });
      }
    } else {
      IN_MEMORY_USERS.push({
        id: userId,
        email: identity.email,
        passwordHash,
        fullName: identity.fullName,
        avatarUrl: identity.avatarUrl,
        role: requestedRole,
        status: 'ACTIVE',
      });
      if (requestedRole === 'SELLER') {
        shopId = randomUUID();
        IN_MEMORY_SHOPS.push({
          id: shopId,
          ownerId: userId,
          name: (dto.shopName ?? `Gian hàng của ${identity.fullName}`)
            .trim()
            .slice(0, 120),
          description: null,
          policyAndPromotions: 'Hiện không có chương trình giảm giá đặc biệt.',
          status: 'ACTIVE',
        });
      }
    }

    const accessToken = this.signToken({
      sub: userId,
      email: identity.email,
      fullName: identity.fullName,
      role: requestedRole,
    });
    return {
      accessToken,
      user: {
        id: userId,
        email: identity.email,
        fullName: identity.fullName,
        role: requestedRole,
        shopId,
      },
    };
  }

  private normalizeAddressInput(
    dto: UserAddressInputDto,
    forceDefault = false,
  ): UserAddressViewDto {
    const recipientName = (dto.recipientName ?? '').trim();
    const phone = (dto.phone ?? '').trim();
    const province = (dto.province ?? '').trim();
    const district = (dto.district ?? '').trim();
    const ward = (dto.ward ?? '').trim();
    const streetAddress = (dto.streetAddress ?? dto.addressLine ?? '').trim();
    const addressLine = (
      dto.addressLine ??
      [streetAddress, ward, district, province].filter(Boolean).join(', ')
    ).trim();

    if (!recipientName) {
      throw new BadRequestException('Vui lòng nhập họ tên người nhận.');
    }
    if (!/^(0|\+84)\d{8,10}$/.test(phone.replace(/[\s.-]/g, ''))) {
      throw new BadRequestException('Số điện thoại người nhận không hợp lệ.');
    }
    if (!province || !addressLine) {
      throw new BadRequestException('Vui lòng nhập đầy đủ tỉnh/thành phố và địa chỉ chi tiết.');
    }

    const label: 'HOME' | 'OFFICE' | 'OTHER' =
      dto.label === 'OFFICE' || dto.label === 'OTHER' ? dto.label : 'HOME';

    return {
      recipientName,
      phone,
      province,
      district,
      ward,
      streetAddress: streetAddress || addressLine,
      addressLine,
      lat: typeof dto.lat === 'number' && Number.isFinite(dto.lat) ? dto.lat : null,
      lng: typeof dto.lng === 'number' && Number.isFinite(dto.lng) ? dto.lng : null,
      label,
      isDefault: forceDefault ? true : Boolean(dto.isDefault),
    };
  }

  private mapAddresses(raw: unknown): UserAddressViewDto[] {
    if (!Array.isArray(raw)) return [];
    return raw.map((item) => {
      const a = item as Record<string, unknown>;
      const street = String(a.streetAddress ?? a.addressLine ?? '').trim();
      const province = String(a.province ?? '').trim();
      const district = String(a.district ?? '').trim();
      const ward = String(a.ward ?? '').trim();
      const line = String(
        a.addressLine ?? [street, ward, district, province].filter(Boolean).join(', '),
      ).trim();
      const rawLabel = a.label;
      const label: 'HOME' | 'OFFICE' | 'OTHER' =
        rawLabel === 'OFFICE' || rawLabel === 'OTHER' ? rawLabel : 'HOME';
      return {
        recipientName: String(a.recipientName ?? a.fullName ?? '').trim(),
        phone: String(a.phone ?? '').trim(),
        province,
        district,
        ward,
        streetAddress: street || line,
        addressLine: line,
        lat: typeof a.lat === 'number' ? a.lat : null,
        lng: typeof a.lng === 'number' ? a.lng : null,
        label,
        isDefault: Boolean(a.isDefault),
      };
    });
  }

  async getMe(current: AuthenticatedUser): Promise<UserProfileResponseDto> {
    const shopId =
      current.role === 'SELLER' ? await this.findOwnedShopId(current.sub) : null;

    if (this.userModel) {
      const doc = (await this.userModel.findById(current.sub).lean()) as
        | (UserModel & { createdAt?: Date })
        | null;
      if (doc) {
        return {
          id: String(doc._id),
          email: doc.email,
          fullName: doc.fullName,
          phone: doc.phone ?? null,
          avatarUrl: doc.avatarUrl ?? null,
          gender: doc.gender ?? null,
          dateOfBirth: doc.dateOfBirth ?? null,
          role: doc.role,
          shopId,
          addresses: this.mapAddresses(doc.addresses),
          createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
        };
      }
    } else {
      const mem = IN_MEMORY_USERS.find((u) => u.id === current.sub);
      if (mem) {
        return {
          id: mem.id,
          email: mem.email,
          fullName: mem.fullName,
          phone: mem.phone ?? null,
          avatarUrl: mem.avatarUrl ?? null,
          gender: mem.gender ?? null,
          dateOfBirth: mem.dateOfBirth ?? null,
          role: mem.role,
          shopId,
          addresses: this.mapAddresses(mem.addresses),
          createdAt: null,
        };
      }
    }

    return {
      id: current.sub,
      email: current.email,
      fullName: current.fullName,
      phone: null,
      avatarUrl: null,
      gender: null,
      dateOfBirth: null,
      role: current.role,
      shopId,
      addresses: [],
      createdAt: null,
    };
  }

  async updateProfile(
    current: AuthenticatedUser,
    dto: UpdateProfileDto,
  ): Promise<UserProfileResponseDto> {
    const patch: Record<string, unknown> = {};

    if (dto.fullName !== undefined) {
      const cleanName = dto.fullName.trim();
      if (cleanName.length < 2 || cleanName.length > 80) {
        throw new BadRequestException('Họ tên phải từ 2 đến 80 ký tự.');
      }
      patch.fullName = cleanName;
    }

    if (dto.phone !== undefined) {
      const cleanPhone = (dto.phone ?? '').trim();
      if (cleanPhone && !/^(0|\+84)\d{8,10}$/.test(cleanPhone.replace(/[\s.-]/g, ''))) {
        throw new BadRequestException('Số điện thoại không hợp lệ (ví dụ: 0905111222).');
      }
      patch.phone = cleanPhone || null;
    }

    if (dto.gender !== undefined) {
      if (dto.gender !== null && !['MALE', 'FEMALE', 'OTHER'].includes(dto.gender)) {
        throw new BadRequestException('Giới tính không hợp lệ.');
      }
      patch.gender = dto.gender;
    }

    if (dto.dateOfBirth !== undefined) {
      const dob = (dto.dateOfBirth ?? '').trim();
      if (dob && !/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
        throw new BadRequestException('Ngày sinh phải theo định dạng YYYY-MM-DD.');
      }
      patch.dateOfBirth = dob || null;
    }

    if (dto.avatarUrl !== undefined) {
      const url = (dto.avatarUrl ?? '').trim();
      if (url && !/^https?:\/\/|^data:image\/(png|jpeg|jpg|webp);base64,/i.test(url)) {
        throw new BadRequestException('Đường dẫn ảnh đại diện không hợp lệ.');
      }
      if (url.length > 500_000) {
        throw new BadRequestException('Ảnh đại diện vượt quá kích thước cho phép.');
      }
      patch.avatarUrl = url || null;
    }

    if (this.userModel) {
      await this.userModel.updateOne({ _id: current.sub }, { $set: patch });
    } else {
      const mem = IN_MEMORY_USERS.find((u) => u.id === current.sub);
      if (mem) {
        Object.assign(mem, patch);
      }
    }

    return this.getMe(current);
  }

  async changePassword(
    current: AuthenticatedUser,
    dto: ChangePasswordDto,
  ): Promise<{ updated: true; message: string }> {
    const currentPassword = dto.currentPassword ?? '';
    const newPassword = dto.newPassword ?? '';
    if (!currentPassword || !newPassword) {
      throw new BadRequestException('Vui lòng nhập mật khẩu hiện tại và mật khẩu mới.');
    }
    if (newPassword.length < 6) {
      throw new BadRequestException('Mật khẩu mới phải từ 6 ký tự trở lên.');
    }
    if (currentPassword === newPassword) {
      throw new BadRequestException('Mật khẩu mới không được trùng mật khẩu hiện tại.');
    }

    if (this.userModel) {
      const doc = await this.userModel
        .findById(current.sub)
        .select('+passwordHash')
        .lean();
      if (!doc || !verifyPassword(currentPassword, doc.passwordHash)) {
        throw new UnauthorizedException('Mật khẩu hiện tại không chính xác.');
      }
      await this.userModel.updateOne(
        { _id: current.sub },
        { $set: { passwordHash: hashPassword(newPassword) } },
      );
    } else {
      const mem = IN_MEMORY_USERS.find((u) => u.id === current.sub);
      if (!mem || !verifyPassword(currentPassword, mem.passwordHash)) {
        throw new UnauthorizedException('Mật khẩu hiện tại không chính xác.');
      }
      mem.passwordHash = hashPassword(newPassword);
    }

    return { updated: true, message: 'Đổi mật khẩu thành công.' };
  }

  private async saveAddressesList(
    userId: string,
    addresses: UserAddressViewDto[],
  ): Promise<void> {
    if (this.userModel) {
      await this.userModel.updateOne({ _id: userId }, { $set: { addresses } });
    } else {
      const mem = IN_MEMORY_USERS.find((u) => u.id === userId);
      if (mem) {
        mem.addresses = addresses;
      }
    }
  }

  async addAddress(
    current: AuthenticatedUser,
    dto: UserAddressInputDto,
  ): Promise<UserProfileResponseDto> {
    const profile = await this.getMe(current);
    const existing = [...profile.addresses];
    if (existing.length >= 10) {
      throw new BadRequestException('Sổ địa chỉ tối đa 10 địa chỉ giao hàng.');
    }
    const nextItem = this.normalizeAddressInput(dto, existing.length === 0);
    const updated = nextItem.isDefault
      ? [...existing.map((a) => ({ ...a, isDefault: false })), nextItem]
      : [...existing, nextItem];

    await this.saveAddressesList(current.sub, updated);
    return this.getMe(current);
  }

  async updateAddress(
    current: AuthenticatedUser,
    index: number,
    dto: Partial<UserAddressInputDto>,
  ): Promise<UserProfileResponseDto> {
    const profile = await this.getMe(current);
    const existing = [...profile.addresses];
    if (!Number.isInteger(index) || index < 0 || index >= existing.length) {
      throw new BadRequestException('Không tìm thấy địa chỉ cần cập nhật.');
    }

    const merged: UserAddressInputDto = {
      ...existing[index],
      ...dto,
    };
    const nextItem = this.normalizeAddressInput(
      merged,
      existing.length === 1 || Boolean(dto.isDefault),
    );
    const updated = existing.map((item, idx) => {
      if (idx === index) return nextItem;
      return nextItem.isDefault ? { ...item, isDefault: false } : item;
    });
    if (!updated.some((a) => a.isDefault) && updated.length > 0) {
      updated[0] = { ...updated[0], isDefault: true };
    }

    await this.saveAddressesList(current.sub, updated);
    return this.getMe(current);
  }

  async deleteAddress(
    current: AuthenticatedUser,
    index: number,
  ): Promise<UserProfileResponseDto> {
    const profile = await this.getMe(current);
    const existing = [...profile.addresses];
    if (!Number.isInteger(index) || index < 0 || index >= existing.length) {
      throw new BadRequestException('Không tìm thấy địa chỉ cần xóa.');
    }

    const updated = existing.filter((_, idx) => idx !== index);
    if (updated.length > 0 && !updated.some((a) => a.isDefault)) {
      updated[0] = { ...updated[0], isDefault: true };
    }

    await this.saveAddressesList(current.sub, updated);
    return this.getMe(current);
  }
}
