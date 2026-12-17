import {
  Body,
  Controller,
  Get,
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
  CreateReviewInput,
  ReviewsService,
  UpdateReviewInput,
} from './reviews.service';

@Controller(['api/v1/reviews', 'reviews'])
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get('my')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('BUYER')
  listMyReviews(@CurrentUser() user: AuthenticatedUser) {
    return this.reviewsService.listBuyerReviews(user.sub);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('BUYER')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateReviewInput,
  ) {
    return this.reviewsService.createReview(user.sub, user.fullName, body);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('BUYER')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() body: UpdateReviewInput,
  ) {
    return this.reviewsService.updateReview(user.sub, id, body);
  }

  @Post(':id/helpful')
  @UseGuards(JwtAuthGuard)
  toggleHelpful(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
  ) {
    return this.reviewsService.toggleHelpful(user.sub, id);
  }
}

@Controller(['api/v1/catalog/products', 'catalog/products'])
export class PublicProductReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Get(':id/reviews')
  getProductReviews(
    @Param('id') productId: string,
    @Query('filter') filter?: 'all' | 'verified' | 'suspicious',
    @Query('sort') sort?: 'newest' | 'helpful',
  ) {
    return this.reviewsService.getPublicProductReviews(productId, {
      filter: filter ?? 'all',
      sort: sort ?? 'newest',
    });
  }

  @Get(':id/reviews/ai-digest')
  getProductReviewAiDigest(
    @Param('id') productId: string,
    @Query('force') force?: string,
  ) {
    return this.reviewsService.getOrGenerateProductReviewAiDigest(productId, {
      force: force === 'true',
    });
  }
}
