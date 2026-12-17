import { Body, Controller, ForbiddenException, Get, HttpCode, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { AuthenticatedUser, CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../auth/roles.guard';
import { AutopilotConfigDto } from '../common/dto/shop-storefront.dto';
import { ApproveCampaignInput, GenerateCampaignInput } from './seller-campaign-plan';
import { SellerCampaignService } from './seller-campaign.service';
import { SellerService } from './seller.service';

@Controller('api/v1/seller')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SELLER')
export class SellerCampaignController {
  constructor(private readonly campaigns: SellerCampaignService, private readonly sellers: SellerService) {}

  private async ownedShop(user: AuthenticatedUser, requested?: string) {
    const shop = await this.sellers.requireOwnedShop(user);
    if (requested !== undefined && requested !== shop.id) throw new ForbiddenException('BR-CAT-01: Gian hàng không thuộc chủ shop.');
    return shop.id;
  }

  @Get('action-proposals')
  async list(@CurrentUser() user: AuthenticatedUser, @Query('status') status?: string, @Query('shopId') shopId?: string) {
    return this.campaigns.list(await this.ownedShop(user, shopId), status);
  }

  @Post('action-proposals/generate')
  async generate(@CurrentUser() user: AuthenticatedUser, @Body() body: GenerateCampaignInput) {
    return this.campaigns.generate(await this.ownedShop(user, body?.shopId), body);
  }

  @Get('action-proposals/:id')
  async get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.campaigns.get(await this.ownedShop(user), id);
  }

  @Post('action-proposals/:id/approve')
  @HttpCode(200)
  async approve(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string, @Body() body: ApproveCampaignInput) {
    return this.campaigns.approve(await this.ownedShop(user), id, body ?? {});
  }

  @Post('action-proposals/:id/rollback')
  @HttpCode(200)
  async rollback(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.campaigns.rollback(await this.ownedShop(user), id);
  }

  @Put('shops/me/autopilot')
  async autopilot(@CurrentUser() user: AuthenticatedUser, @Body() body: AutopilotConfigDto) {
    return this.campaigns.setAutopilot(await this.ownedShop(user), body);
  }
}
