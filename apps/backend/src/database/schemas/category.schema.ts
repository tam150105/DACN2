import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { ProductCategory, TargetGender } from '../../common/dto/sku-response.dto';

export type CategoryDocument = HydratedDocument<CategoryModel>;

@Schema({ _id: false })
export class SubCategoryItemSubdocument {
  @Prop({ required: true, trim: true })
  slug!: string;

  @Prop({ required: true, trim: true })
  name!: string;
}

export const SubCategoryItemSchema = SchemaFactory.createForClass(
  SubCategoryItemSubdocument,
);

@Schema({ collection: 'categories', timestamps: true })
export class CategoryModel {
  @Prop({ type: String, required: true })
  _id!: string; // e.g. 'thoi-trang-nam', 'thoi-trang-nu', 'trang-diem', 'cham-soc-da'

  @Prop({ required: true, unique: true, trim: true })
  slug!: string;

  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({
    type: String,
    required: true,
    enum: ['FASHION', 'LIPSTICK', 'SKINCARE'],
    index: true,
  })
  aiCategory!: ProductCategory;

  @Prop({
    type: [String],
    default: [],
  })
  aiCategories?: ProductCategory[];

  @Prop({
    type: String,
    required: true,
    enum: ['MALE', 'FEMALE', 'UNISEX'],
    index: true,
  })
  targetGender!: TargetGender;

  @Prop({ default: 0 })
  order!: number;

  @Prop({ type: [SubCategoryItemSchema], default: [] })
  subCategories!: SubCategoryItemSubdocument[];
}

export const CategorySchema = SchemaFactory.createForClass(CategoryModel);
