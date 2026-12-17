import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, InferSchemaType } from 'mongoose';
import { ProductSchema } from '../catalog/catalog.schema';
import { reviewQuery } from '../review/review.controller';
import { ProductAiService } from './product-ai.service';

@Controller('catalog/products')
export class ProductAiController {
  constructor(@InjectModel('Product') private readonly products: Model<InferSchemaType<typeof ProductSchema>>,
    private readonly ai: ProductAiService) {}
  @Get(':id/ai-summary')
  async summary(@Param('id') id: string) {
    const {productId} = reviewQuery('1',undefined,id);
    if (!await this.products.exists({_id:productId,status:'active'})) throw new NotFoundException('Không tìm thấy sản phẩm.');
    return this.ai.summary(productId!);
  }
}
