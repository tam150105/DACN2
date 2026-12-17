import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthenticatedUser, CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../auth/roles.guard';
import {
  DecideCaseDto,
  OpenCaseDto,
  PlatformCampaignBannerDto,
  PlatformCommissionRatesDto,
  PlatformTopSloganDto,
  PlatformUiThemePackDto,
  ReasonCode,
  ShopBadgeType,
} from './admin.dto';
import { AdminOpsService } from './admin-ops.service';
import { AdminService } from './admin.service';

@Controller('api/v1/admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly ops: AdminOpsService,
  ) {}

  @Get('overview')
  overview() {
    return this.ops.getOverview();
  }

  @Get('shops')
  listShops(@Query('q') q?: string, @Query('status') status?: string) {
    return this.ops.listShops(q, status);
  }

  @Patch('shops/:shopId/badge')
  updateShopBadge(
    @CurrentUser() user: AuthenticatedUser,
    @Param('shopId') shopId: string,
    @Body() body: { badge: ShopBadgeType },
  ) {
    return this.ops.updateShopBadge(user, shopId, body?.badge);
  }

  @Post('shops/:shopId/moderate')
  @HttpCode(200)
  moderateShop(
    @CurrentUser() user: AuthenticatedUser,
    @Param('shopId') shopId: string,
    @Body() body: { action: 'WARN' | 'RESTRICT' | 'RESTORE_SALE'; reasonCode: ReasonCode },
  ) {
    return this.ops.moderateShopQuick(user, shopId, body);
  }

  @Get('products')
  listProducts(
    @Query('q') q?: string,
    @Query('shopId') shopId?: string,
    @Query('category') category?: string,
    @Query('status') status?: string,
  ) {
    return this.ops.listProducts({ q, shopId, category, status });
  }

  @Post('products/:productId/moderate')
  @HttpCode(200)
  moderateProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('productId') productId: string,
    @Body() body: { action: 'WARN' | 'RESTRICT' | 'RESTORE_SALE'; reasonCode: ReasonCode },
  ) {
    return this.ops.moderateProductQuick(user, productId, body);
  }

  @Get('categories')
  listCategories() {
    return this.ops.listCategories();
  }

  @Post('categories/:slug/subcategories')
  addSubCategory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('slug') slug: string,
    @Body() body: { name: string },
  ) {
    return this.ops.addSubCategory(user, slug, body?.name);
  }

  @Delete('categories/:slug/subcategories/:subSlug')
  removeSubCategory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('slug') slug: string,
    @Param('subSlug') subSlug: string,
  ) {
    return this.ops.removeSubCategory(user, slug, subSlug);
  }

  @Get('review-queue')
  @Header('Cache-Control', 'no-store')
  listReviewQueue(@Query('filter') filter?: string, @Query('q') q?: string) {
    return this.ops.listReviewQueue(filter || 'FLAGGED_PENDING', q);
  }

  @Post('reviews/:reviewId/moderate')
  @HttpCode(200)
  moderateReview(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reviewId') reviewId: string,
    @Body() body: { action: 'CLEAR_FLAG' | 'HIDE_REVIEW' | 'RESTORE_REVIEW'; reasonCode: ReasonCode; expectedRevision: number },
  ) {
    return this.ops.moderateReviewQuick(user, reviewId, body);
  }

  @Get('orders')
  listOrders(
    @Query('status') status?: string,
    @Query('paymentMethod') paymentMethod?: string,
    @Query('shopId') shopId?: string,
    @Query('q') q?: string,
  ) {
    return this.ops.listOrders({ status, paymentMethod, shopId, q });
  }

  @Get('users')
  listUsers(@Query('role') role?: string, @Query('status') status?: string, @Query('q') q?: string) {
    return this.ops.listUsers({ role, status, q });
  }

  @Patch('users/:userId/status')
  updateUserStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId') userId: string,
    @Body() body: { status: 'ACTIVE' | 'BANNED'; reasonCode: ReasonCode },
  ) {
    return this.ops.updateUserStatus(user, userId, body);
  }

  @Get('marketing')
  getMarketing() {
    return this.ops.getMarketing();
  }

  @Patch('marketing/banner')
  updateCampaignBanner(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Partial<PlatformCampaignBannerDto>,
  ) {
    return this.ops.updateCampaignBanner(user, body);
  }

  @Patch('marketing/top-slogan')
  updateTopSlogan(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Partial<PlatformTopSloganDto>,
  ) {
    return this.ops.updateTopSlogan(user, body);
  }

  @Patch('marketing/ui-theme-pack')
  updateUiThemePack(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Partial<PlatformUiThemePackDto>,
  ) {
    return this.ops.updateUiThemePack(user, body);
  }

  @Get('finance')
  getFinance() {
    return this.ops.getFinance();
  }

  @Patch('finance/commission')
  updateCommission(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: Partial<PlatformCommissionRatesDto>,
  ) {
    return this.ops.updateCommissionRates(user, body);
  }

  @Get('cases')
  list(@Query('status') status?: string, @Query('targetType') targetType?: string) {
    return this.admin.list(status, targetType);
  }

  @Get('cases/:id')
  @Header('Cache-Control', 'no-store')
  detail(@Param('id') id: string) {
    return this.admin.detail(id);
  }

  @Get('audit-events')
  async audit(@Query('caseId') caseId?: string) {
    const rows = await this.admin.audit(caseId);
    return this.ops.enrichAuditEvents(rows).catch(() => rows);
  }

  @Post('cases')
  open(@CurrentUser() user: AuthenticatedUser, @Body() body: OpenCaseDto) {
    return this.admin.open(user, body);
  }

  @Post('cases/:id/decisions')
  @HttpCode(200)
  decide(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: DecideCaseDto) {
    return this.admin.decide(user, id, body);
  }

  @Get('pulse')
  pulse() {
    return this.admin.pulse();
  }
}

@Controller('api/v1/seller/moderation-notifications')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SELLER')
export class SellerModerationController {
  constructor(private readonly admin: AdminService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.admin.sellerNotifications(user.sub);
  }
}
