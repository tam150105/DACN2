import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  AuthenticatedUser,
  CurrentUser,
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../auth/roles.guard';
import {
  SellerReviewsQueryDto,
  SellerReviewsService,
} from './seller-reviews.service';

@Controller(['api/v1/seller/reviews', 'seller/reviews'])
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SELLER')
export class SellerReviewsController {
  constructor(private readonly sellerReviewsService: SellerReviewsService) {}

  @Get()
  async listShopReviews(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SellerReviewsQueryDto,
  ) {
    return this.sellerReviewsService.listShopReviews(user, query);
  }

  @Post(':reviewId/reply-draft')
  @HttpCode(HttpStatus.OK)
  async generateReplyDraft(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reviewId') reviewId: string,
  ) {
    return this.sellerReviewsService.generateReplyDraft(user, reviewId);
  }

  @Put(':reviewId/reply-publish')
  async publishReply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('reviewId') reviewId: string,
    @Body() body: { replyText?: string; publishedText?: string },
  ) {
    return this.sellerReviewsService.publishReply(
      user,
      reviewId,
      body?.replyText ?? body?.publishedText ?? '',
    );
  }
}
