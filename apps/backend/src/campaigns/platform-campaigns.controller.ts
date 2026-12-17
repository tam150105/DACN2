import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Optional,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request } from 'express';
import {
  AuthenticatedUser,
  CurrentUser,
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../auth/roles.guard';
import {
  SELLER_MEDIA_MAX_BYTES,
  UploadedSellerFile,
} from '../seller/seller-media.service';
import {
  CreatePlatformCampaignDto,
  CreatePlatformVoucherDto,
  NominateCampaignProductDto,
  PlatformCampaignsService,
} from './platform-campaigns.service';

@Controller(['api/v1/campaigns', 'campaigns'])
export class PublicCampaignsController {
  constructor(
    private readonly service: PlatformCampaignsService,
    @Optional() private readonly jwtService?: JwtService,
  ) {}

  private extractOptionalBuyerId(req: Request, queryBuyerId?: string): string | null {
    const auth = req.headers.authorization;
    if (typeof auth === 'string' && auth.startsWith('Bearer ') && this.jwtService) {
      try {
        const payload = this.jwtService.verify<{ sub?: string }>(auth.slice(7).trim());
        if (payload?.sub) return String(payload.sub);
      } catch {
        // Ignore expired/invalid optional token on public route
      }
    }
    return queryBuyerId?.trim() || null;
  }

  @Get('home-showcase')
  getHomeShowcase(@Req() req: Request, @Query('buyerId') buyerId?: string) {
    return this.service.getPublicHomeShowcase(this.extractOptionalBuyerId(req, buyerId));
  }

  @Get('vouchers/active')
  listActiveVouchers(@Req() req: Request, @Query('buyerId') buyerId?: string) {
    return this.service.listActivePlatformVouchers(
      this.extractOptionalBuyerId(req, buyerId),
    );
  }

  @Post('vouchers/:voucherId/claim')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  claimVoucher(
    @CurrentUser() user: AuthenticatedUser,
    @Param('voucherId') voucherId: string,
  ) {
    return this.service.claimPlatformVoucher(user, voucherId);
  }

  @Get(':slug')
  getCampaignBySlug(
    @Param('slug') slug: string,
    @Req() req: Request,
    @Query('buyerId') buyerId?: string,
  ) {
    return this.service.getPublicCampaignBySlug(
      slug,
      this.extractOptionalBuyerId(req, buyerId),
    );
  }
}

@Controller(['api/v1/seller/platform-campaigns', 'seller/platform-campaigns'])
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SELLER')
export class SellerPlatformCampaignsController {
  constructor(private readonly service: PlatformCampaignsService) {}

  @Get()
  getWorkspace(@CurrentUser() user: AuthenticatedUser) {
    return this.service.getSellerCampaignWorkspace(user);
  }

  @Post(':campaignId/nominate')
  @HttpCode(HttpStatus.CREATED)
  nominateProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('campaignId') campaignId: string,
    @Body() body: NominateCampaignProductDto,
  ) {
    return this.service.nominateProductForCampaign(user, campaignId, body);
  }

  @Delete('nominations/:itemId')
  withdrawNomination(
    @CurrentUser() user: AuthenticatedUser,
    @Param('itemId') itemId: string,
  ) {
    return this.service.withdrawSellerNomination(user, itemId);
  }
}

@Controller(['api/v1/admin/campaigns', 'admin/campaigns'])
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminCampaignsController {
  constructor(private readonly service: PlatformCampaignsService) {}

  @Get('dashboard')
  getDashboard() {
    return this.service.getAdminCampaignDashboard();
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  createCampaign(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreatePlatformCampaignDto,
  ) {
    return this.service.createCampaign(user, body);
  }

  @Patch(':campaignId')
  updateCampaign(
    @CurrentUser() user: AuthenticatedUser,
    @Param('campaignId') campaignId: string,
    @Body() body: Partial<CreatePlatformCampaignDto>,
  ) {
    return this.service.updateCampaign(user, campaignId, body);
  }

  @Post('upload-banner')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: SELLER_MEDIA_MAX_BYTES + 1024 * 1024 },
      fileFilter: (_req, file, cb) => {
        const mime = (file.mimetype || '').toLowerCase();
        if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime)) {
          return cb(
            new BadRequestException(
              'Định dạng ảnh banner không hợp lệ. Chỉ nhận JPG, PNG hoặc WEBP.',
            ) as unknown as null,
            false,
          );
        }
        return cb(null, true);
      },
    }),
  )
  uploadBanner(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedSellerFile | undefined,
  ) {
    return this.service.uploadCampaignBanner(user, file);
  }

  @Patch('nominations/:itemId/review')
  reviewNomination(
    @CurrentUser() user: AuthenticatedUser,
    @Param('itemId') itemId: string,
    @Body() body: { status: 'APPROVED' | 'REJECTED'; reviewNote?: string },
  ) {
    return this.service.reviewCampaignNomination(user, itemId, body);
  }

  @Post(':campaignId/quick-add')
  @HttpCode(HttpStatus.CREATED)
  quickAddProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param('campaignId') campaignId: string,
    @Body() body: NominateCampaignProductDto,
  ) {
    return this.service.adminQuickAddProductToCampaign(user, campaignId, body);
  }

  @Post('vouchers')
  @HttpCode(HttpStatus.CREATED)
  createPlatformVoucher(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreatePlatformVoucherDto,
  ) {
    return this.service.createPlatformVoucher(user, body);
  }

  @Patch('vouchers/:voucherId')
  updatePlatformVoucher(
    @CurrentUser() user: AuthenticatedUser,
    @Param('voucherId') voucherId: string,
    @Body() body: Partial<CreatePlatformVoucherDto>,
  ) {
    return this.service.updatePlatformVoucher(user, voucherId, body);
  }
}
