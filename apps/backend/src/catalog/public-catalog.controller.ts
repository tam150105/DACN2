import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { PublicProductDto } from '../common/dto/sku-response.dto';
import {
  CompareProductsRequestDto,
  ProductCompareResponseDto,
  ProductCompareService,
} from './product-compare.service';
import {
  PublicCatalogService,
  PublicShopDto,
} from './public-catalog.service';
import { CategoryTreeNode } from './shopee-taxonomy.constant';
import {
  UploadedImageLike,
  VISUAL_SEARCH_MAX_BYTES,
  VisualSearchFiltersDto,
  VisualSearchResponseDto,
  VisualSearchService,
} from './visual-search.service';

@Controller(['api/v1/catalog', 'catalog'])
export class PublicCatalogController {
  constructor(
    private readonly catalogService: PublicCatalogService,
    private readonly visualSearchService: VisualSearchService,
    private readonly productCompareService: ProductCompareService,
  ) {}

  @Get('platform-config')
  getPlatformConfig() {
    return this.catalogService.getPublicPlatformConfig();
  }

  @Get('categories')
  listCategories(): Promise<CategoryTreeNode[]> {
    return this.catalogService.listCategories();
  }

  @Get('products')
  listProducts(
    @Query('q') q?: string,
    @Query('category') category?: string,
    @Query('gender') gender?: string,
    @Query('subCategory') subCategory?: string,
    @Query('categorySlug') categorySlug?: string,
    @Query('shopId') shopId?: string,
  ): Promise<PublicProductDto[]> {
    return this.catalogService.listProducts({
      q,
      category,
      gender,
      subCategory,
      categorySlug,
      shopId,
    });
  }

  @Get('products/:id')
  getProductById(@Param('id') id: string): Promise<PublicProductDto> {
    return this.catalogService.getProductById(id);
  }

  @Get('shops')
  listShops(): Promise<PublicShopDto[]> {
    return this.catalogService.listShops();
  }

  @Get('shops/:shopId')
  getShopById(@Param('shopId') shopId: string): Promise<PublicShopDto> {
    return this.catalogService.getShopById(shopId);
  }

  /**
   * DAC-25: 2-step Visual Search (YOLOv8n + CLIP 512d + MongoDB Atlas `$vectorSearch`).
   */
  @Post('visual-search')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('image', {
      limits: {
        // Allow slightly above 5MB at Multer layer so our validator returns clean 400 Bad Request
        fileSize: VISUAL_SEARCH_MAX_BYTES + 2 * 1024 * 1024,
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
  visualSearch(
    @UploadedFile() file: UploadedImageLike | undefined,
    @Body() body: VisualSearchFiltersDto,
  ): Promise<VisualSearchResponseDto> {
    return this.visualSearchService.visualSearch(file, body ?? {});
  }

  /**
   * DAC-26: Compare 2–3 ACTIVE products in the SAME category + AI Harness verdict (`D-043`).
   */
  @Post('compare')
  @HttpCode(HttpStatus.OK)
  compareProducts(
    @Body() body: CompareProductsRequestDto,
  ): Promise<ProductCompareResponseDto> {
    return this.productCompareService.compareProducts(body);
  }
}
