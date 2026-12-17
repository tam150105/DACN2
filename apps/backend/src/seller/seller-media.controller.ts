import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  AuthenticatedUser,
  CurrentUser,
  JwtAuthGuard,
  Roles,
  RolesGuard,
} from '../auth/roles.guard';
import { SellerMediaUploadResponseDto } from '../common/dto/shop-storefront.dto';
import {
  SELLER_MEDIA_MAX_BYTES,
  SellerMediaService,
  UploadedSellerFile,
} from './seller-media.service';
import { SellerService } from './seller.service';

@Controller(['api/v1/seller/media', 'seller/media'])
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SELLER')
export class SellerMediaController {
  constructor(
    private readonly sellerService: SellerService,
    private readonly mediaService: SellerMediaService,
  ) {}

  @Post('upload')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        // Allow slightly above 5MB at Multer layer so SellerMediaService returns clean 400 Bad Request
        fileSize: SELLER_MEDIA_MAX_BYTES + 2 * 1024 * 1024,
      },
      fileFilter: (_req, file, cb) => {
        const mime = (file.mimetype || '').toLowerCase();
        if (
          !['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime)
        ) {
          return cb(
            new BadRequestException(
              `Định dạng ảnh không hỗ trợ (${mime || 'unknown'}). Chỉ nhận image/jpeg, image/png hoặc image/webp.`,
            ) as unknown as null,
            false,
          );
        }
        return cb(null, true);
      },
    }),
  )
  async uploadMedia(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: UploadedSellerFile | undefined,
    @Body('folder') folder?: string,
  ): Promise<SellerMediaUploadResponseDto> {
    const shop = await this.sellerService.getMyShop(user);
    const shopKey = shop?.id || user.sub;
    return this.mediaService.uploadImage(shopKey, file, folder);
  }
}
