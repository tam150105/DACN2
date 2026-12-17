/**
 * Dữ liệu mẫu dùng chung cho Sprint 1 (`T008` / `DAC-1`)
 * Giúp Nguyên (`TV2` - Catalog Web/App) và Nghĩa (`TV3` - AI Harness) có sẵn dữ liệu
 * 3 ngành (FASHION, LIPSTICK, SKINCARE) để code và test song song.
 */

import {
  PublicProductDto,
  ProductCategory,
  ProductReviewSummaryDto,
  toPublicSkuDto,
} from '../common/dto/sku-response.dto';

export interface SeedSkuRecord {
  id: string;
  skuCode: string;
  attributes: Record<string, string>;
  sellingPrice: number;
  stock: number;
  version: number;
}

export interface SeedProductRecord {
  id: string;
  shopId: string;
  shopName: string;
  category: ProductCategory;
  name: string;
  description: string;
  images?: string[];
  weightGrams?: number;
  policyAndPromotions: string;
  reviewSummary?: ProductReviewSummaryDto;
  status: 'ACTIVE' | 'INACTIVE';
  variants: SeedSkuRecord[];
}

export const SPRINT1_SEED_PRODUCTS: SeedProductRecord[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    shopId: 'aaaa1111-1111-4111-8111-111111111111',
    shopName: 'Shop Thời Trang A (Việt Hàn Style)',
    category: 'FASHION',
    name: 'Áo Thun Cotton Compact Form Rộng',
    description: 'Áo thun 100% cotton thoáng mát, giữ form tốt sau nhiều lần giặt.',
    images: ['https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800'],
    weightGrams: 250,
    policyAndPromotions:
      'Giảm 10% cho đơn từ 300.000đ. Đổi size miễn phí trong 7 ngày nếu còn nguyên tem mác. Không có chương trình đồng giá 1.000đ.',
    reviewSummary: { reviewCount: 0, avgRating: 0, aspectScores: {} },
    status: 'ACTIVE',
    variants: [
      {
        id: '22222222-1111-4111-8111-111111111101',
        skuCode: 'AO-COTTON-TRANG-M',
        attributes: { color: 'Trắng', size: 'M' },
        sellingPrice: 199000,
        stock: 25,
        version: 1,
      },
      {
        id: '22222222-1111-4111-8111-111111111102',
        skuCode: 'AO-COTTON-DEN-L',
        attributes: { color: 'Đen', size: 'L' },
        sellingPrice: 199000,
        stock: 18,
        version: 1,
      },
    ],
  },
  {
    id: '11111111-2222-4222-8222-222222222201',
    shopId: 'bbbb2222-2222-4222-8222-222222222222',
    shopName: 'Shop Mỹ Phẩm B (Glow Beauty)',
    category: 'LIPSTICK',
    name: 'Son Kem Lì Nhung Mịn Velvet Tint',
    description: 'Son kem lì lên màu chuẩn, lâu trôi 6-8 tiếng, không gây khô môi.',
    images: ['https://images.unsplash.com/photo-1586495777744-4413f21062fa?w=800'],
    weightGrams: 80,
    policyAndPromotions:
      'Tặng kèm 1 bông tẩy trang mini cho đơn từ 250.000đ. Cam kết hàng chính hãng 100%.',
    reviewSummary: { reviewCount: 0, avgRating: 0, aspectScores: {} },
    status: 'ACTIVE',
    variants: [
      {
        id: '22222222-2222-4222-8222-222222222201',
        skuCode: 'SON-VELVET-01-DO-DAT',
        attributes: { shade: '#01 Đỏ Đất', weight: '4.5g' },
        sellingPrice: 245000,
        stock: 40,
        version: 1,
      },
    ],
  },
  {
    id: '11111111-3333-4333-8333-333333333301',
    shopId: 'bbbb2222-2222-4222-8222-222222222222',
    shopName: 'Shop Mỹ Phẩm B (Glow Beauty)',
    category: 'SKINCARE',
    name: 'Serum Cấp Ẩm Phục Hồi Da B5 + HA',
    description: 'Tinh chất cấp ẩm sâu, làm dịu da nhạy cảm, thấm nhanh không nhờn rít.',
    images: ['https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=800'],
    weightGrams: 150,
    policyAndPromotions:
      'Giảm 15.000đ khi mua kèm kem dưỡng. Hỗ trợ tư vấn loại da miễn phí.',
    reviewSummary: { reviewCount: 0, avgRating: 0, aspectScores: {} },
    status: 'ACTIVE',
    variants: [
      {
        id: '22222222-3333-4333-8333-333333333301',
        skuCode: 'SERUM-B5-30ML',
        attributes: { volume: '30ml', skinType: 'Mọi loại da' },
        sellingPrice: 320000,
        stock: 15,
        version: 1,
      },
    ],
  },
  {
    id: '11111111-1111-4111-8111-111111111199',
    shopId: 'aaaa1111-1111-4111-8111-111111111111',
    shopName: 'Shop Thời Trang A (Việt Hàn Style)',
    category: 'FASHION',
    name: 'Áo Khoác Denim Ngừng Kinh Doanh (Test BR-CAT-03)',
    description: 'Sản phẩm mẫu ở trạng thái INACTIVE để kiểm chứng không hiển thị công khai.',
    images: [],
    weightGrams: 400,
    policyAndPromotions:
      'Giảm 10% cho đơn từ 300.000đ. Đổi size miễn phí trong 7 ngày nếu còn nguyên tem mác. Không có chương trình đồng giá 1.000đ.',
    reviewSummary: { reviewCount: 0, avgRating: 0, aspectScores: {} },
    status: 'INACTIVE',
    variants: [
      {
        id: '22222222-1111-4111-8111-111111111199',
        skuCode: 'AO-DENIM-INACTIVE-L',
        attributes: { color: 'Xanh đậm', size: 'L' },
        sellingPrice: 399000,
        stock: 5,
        version: 1,
      },
    ],
  },
];

export function getPublicSeedCatalog(): PublicProductDto[] {
  return SPRINT1_SEED_PRODUCTS.filter((p) => p.status === 'ACTIVE').map((p) => ({
    id: p.id,
    shopId: p.shopId,
    shopName: p.shopName,
    category: p.category,
    name: p.name,
    description: p.description,
    images: p.images ?? [],
    weightGrams: p.weightGrams ?? 200,
    policyAndPromotions: p.policyAndPromotions,
    reviewSummary: p.reviewSummary ?? { reviewCount: 0, avgRating: 0, aspectScores: {} },
    variants: p.variants.map(toPublicSkuDto),
  }));
}
