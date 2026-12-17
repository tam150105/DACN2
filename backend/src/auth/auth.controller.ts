import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AuthService, sessionCookie } from './auth.service';
import { AuthAttemptGuard, AuthGuard, AuthRequest } from './auth.guard';
type CookieResponse = { setHeader(name: string, value: string): void };

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  @Post('register') @UseGuards(AuthAttemptGuard)
  register(@Body() body: unknown) { return this.auth.register(body); }
  @Post('login') @HttpCode(200) @UseGuards(AuthAttemptGuard)
  async login(@Body() body: unknown, @Res({ passthrough: true }) response: CookieResponse) {
    const result = await this.auth.login(body);
    response.setHeader('Set-Cookie', sessionCookie(result.token));
    response.setHeader('Cache-Control', 'no-store');
    return { user: result.user };
  }
  @Get('me') @UseGuards(AuthGuard)
  me(@Req() request: AuthRequest, @Res({ passthrough: true }) response: CookieResponse) {
    response.setHeader('Cache-Control', 'no-store'); return { user: request.user };
  }
  @Post('logout') @HttpCode(200) @UseGuards(AuthAttemptGuard)
  async logout(@Req() request: AuthRequest, @Res({ passthrough: true }) response: CookieResponse) {
    await this.auth.logout(request.headers.cookie as string | undefined);
    response.setHeader('Set-Cookie', sessionCookie('', 0));
    response.setHeader('Cache-Control', 'no-store'); return { ok: true };
  }
}
@Controller('seller') @UseGuards(AuthGuard)
export class SellerController {
  constructor(private readonly auth: AuthService) {}
  @Get('shop')
  async shop(@Req() request: AuthRequest) {
    const shop = await this.auth.ownedShop(request.user);
    return { id: String(shop._id), name: shop.name, slug: shop.slug };
  }
  @Post('shop')
  createShop(@Req() request: AuthRequest, @Body() body: unknown) { return this.auth.createShop(request.user, body); }
}
