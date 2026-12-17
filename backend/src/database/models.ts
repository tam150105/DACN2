import { Connection, InferSchemaType, Model, Schema } from 'mongoose';
import { UserSchema, ShopSchema } from '../user/user.schema';
import { CategorySchema, ProductSchema, CatalogProfileSchema } from '../catalog/catalog.schema';
import { CartSchema, OrderSchema } from '../order/order.schema';
import { ReviewSchema } from '../review/review.schema';
import { ReviewAnalysisSchema } from '../analytics/review-analysis.schema';
import { SessionSchema } from '../auth/auth.schema';

export const modelDefinitions = [
  { name: 'CatalogProfile', schema: CatalogProfileSchema },
  { name: 'User', schema: UserSchema }, { name: 'Shop', schema: ShopSchema },
  { name: 'Category', schema: CategorySchema }, { name: 'Product', schema: ProductSchema },
  { name: 'Cart', schema: CartSchema }, { name: 'Order', schema: OrderSchema },
  { name: 'Review', schema: ReviewSchema }, { name: 'ReviewAnalysis', schema: ReviewAnalysisSchema },
  { name: 'Session', schema: SessionSchema },
];
function register<S extends Schema>(connection: Connection, name: string, schema: S): Model<InferSchemaType<S>> {
  return connection.models[name] ?? connection.model(name, schema);
}
export function registerModels(connection: Connection) {
  return {
    CatalogProfile: register(connection, 'CatalogProfile', CatalogProfileSchema),
    User: register(connection, 'User', UserSchema), Shop: register(connection, 'Shop', ShopSchema),
    Category: register(connection, 'Category', CategorySchema), Product: register(connection, 'Product', ProductSchema),
    Cart: register(connection, 'Cart', CartSchema), Order: register(connection, 'Order', OrderSchema),
    Review: register(connection, 'Review', ReviewSchema), ReviewAnalysis: register(connection, 'ReviewAnalysis', ReviewAnalysisSchema),
    Session: register(connection, 'Session', SessionSchema),
  };
}
export function mongoUri() {
  return process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/dacn2_demo';
}
