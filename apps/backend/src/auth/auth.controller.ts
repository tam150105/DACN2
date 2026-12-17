import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  AuthService,
  ChangePasswordDto,
  GoogleAuthDto,
  LoginDto,
  RegisterDto,
  UpdateProfileDto,
  UserAddressInputDto,
} from './auth.service';
import { AuthenticatedUser, CurrentUser, JwtAuthGuard } from './roles.guard';

@Controller(['api/v1/auth', 'auth'])
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  async register(@Body() body: RegisterDto) {
    return this.authService.register(body);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: LoginDto) {
    return this.authService.login(body);
  }

  @Post('google')
  @HttpCode(HttpStatus.OK)
  async googleLogin(@Body() body: GoogleAuthDto) {
    return this.authService.loginWithGoogle(body);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user);
  }

  @Patch('profile')
  @UseGuards(JwtAuthGuard)
  async updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: UpdateProfileDto,
  ) {
    return this.authService.updateProfile(user, body);
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user, body);
  }

  @Post('addresses')
  @UseGuards(JwtAuthGuard)
  async addAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: UserAddressInputDto,
  ) {
    return this.authService.addAddress(user, body);
  }

  @Patch('addresses/:index')
  @UseGuards(JwtAuthGuard)
  async updateAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Param('index', ParseIntPipe) index: number,
    @Body() body: Partial<UserAddressInputDto>,
  ) {
    return this.authService.updateAddress(user, index, body);
  }

  @Delete('addresses/:index')
  @UseGuards(JwtAuthGuard)
  async deleteAddress(
    @CurrentUser() user: AuthenticatedUser,
    @Param('index', ParseIntPipe) index: number,
  ) {
    return this.authService.deleteAddress(user, index);
  }
}
