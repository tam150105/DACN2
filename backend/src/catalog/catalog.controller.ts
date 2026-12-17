import { BadRequestException, Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { InferSchemaType, Model, isObjectIdOrHexString } from 'mongoose';
import { CategorySchema, ProductSchema, resolveCatalogPage } from './catalog.schema';

@Controller('catalog')
export class CatalogController {
  constructor(
    @InjectModel('Product') private readonly products: Model<InferSchemaType<typeof ProductSchema>>,
    @InjectModel('Category') private readonly categories: Model<InferSchemaType<typeof CategorySchema>>,
  ) {}

  @Get('categories')
  categoriesList() {
    return this.categories.find({ active: true }).select('name slug industry parentId').sort({ name: 1 }).lean();
  }

  @Get('products')
  async list(@Query('industry') industry?: string, @Query('page') rawPage = '1', @Query('limit') rawLimit = '20') {
    const page = Number(rawPage), limit = Number(rawLimit);
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000 || !Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
      throw new BadRequestException('page: 1–1000; limit: 1–50.');
    }
    if (industry && !['fashion', 'beauty'].includes(industry)) throw new BadRequestException('industry phải là fashion hoặc beauty.');
    const filter = { status: 'active', ...(industry ? { industry } : {}) };
    const [result] = await this.products.aggregate([
      {$match:filter},{$lookup:{from:'shops',localField:'shopId',foreignField:'_id',as:'publicShop'}},
      {$match:{publicShop:{$elemMatch:{status:'active'}}}},
      {$facet:{items:[{$sort:{createdAt:-1,_id:-1}},{$skip:(page-1)*limit},{$limit:limit},
        {$project:{shopId:1,categoryId:1,industry:1,name:1,images:1,variants:1,ratingSummary:1,'cosmeticDetails.productType':1,catalogProfileId:1,offerMode:1}}],total:[{$count:'count'}]}},
    ]).option({maxTimeMS:3000});
    const items=result?.items??[],total=result?.total[0]?.count??0;
    const resolved = (await resolveCatalogPage(items, this.products)).map(result => {
      return { ...result, cosmeticDetails: result.cosmeticDetails ? { productType: result.cosmeticDetails.productType } : undefined };
    });
    return { page, limit, total, items: resolved };
  }

  @Get('products/:id')
  async detail(@Param('id') id: string) {
    if (!isObjectIdOrHexString(id)) throw new BadRequestException('ID sản phẩm không hợp lệ.');
    const product = await this.products.findOne({ _id: id, status: 'active' })
      .select('-__v').lean();
    if (!product || !await this.products.db.model('Shop').exists({_id:product.shopId,status:'active'})) throw new NotFoundException('Không tìm thấy sản phẩm.');
    return (await resolveCatalogPage([product], this.products))[0];
  }
}
