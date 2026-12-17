import { SellerProductDto, StorefrontBlockDto } from '../../services/sellerApi';

export type SellerNavSection =
  | 'overview'
  | 'orders'
  | 'shipping_settings'
  | 'products'
  | 'product_new'
  | 'ai_playbook'
  | 'ai_inventory'
  | 'ai_inventory_dashboard'
  | 'ai_optimizer'
  | 'ai_doctor'
  | 'ai_radar'
  | 'marketing'
  | 'platform_campaigns'
  | 'reviews'
  | 'finance'
  | 'decoration'
  | 'settings';

export type ProductQuickFilter =
  | 'ALL'
  | 'ACTIVE'
  | 'OUT_OF_STOCK'
  | 'INACTIVE'
  | 'WARNING_SHIELD';

export interface SellerDemoAccount {
  email: string;
  label: string;
  tag: string;
  badgeColor: string;
  isMallSprint4?: boolean;
}

export const SELLER_DEMO_ACCOUNTS: SellerDemoAccount[] = [
  {
    email: 'seller.coolmate@vku.udn.vn',
    label: 'Coolmate Official',
    tag: 'Thời Trang Nam',
    badgeColor: '#111827',
    isMallSprint4: true,
  },
  {
    email: 'seller.teelab@vku.udn.vn',
    label: 'TEELAB VIETNAM',
    tag: 'Streetwear Unisex',
    badgeColor: '#e11d48',
    isMallSprint4: true,
  },
  {
    email: 'seller.laroche@vku.udn.vn',
    label: 'La Roche-Posay Mall',
    tag: 'Sắc Đẹp · Skincare',
    badgeColor: '#0284c7',
    isMallSprint4: true,
  },
  {
    email: 'seller.romand@vku.udn.vn',
    label: 'Rom&nd Official',
    tag: 'Sắc Đẹp · Son môi',
    badgeColor: '#be185d',
    isMallSprint4: true,
  },
  {
    email: 'seller.fashion@vku.udn.vn',
    label: 'Shop Thời Trang A',
    tag: 'Tài khoản cơ sở',
    badgeColor: '#3f3f46',
  },
  {
    email: 'seller.beauty@vku.udn.vn',
    label: 'Shop Mỹ Phẩm B',
    tag: 'Tài khoản cơ sở',
    badgeColor: '#be185d',
  },
];

export interface DecorationTemplatePreset {
  id: 'streetwear' | 'skincare_med' | 'beauty_editorial';
  name: string;
  subtitle: string;
  themeColor: string;
  buildBlocks: (
    shopName: string,
    products: SellerProductDto[],
  ) => StorefrontBlockDto[];
}

const FALLBACK_HERO =
  'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1200';
const FALLBACK_SKIN =
  'https://images.unsplash.com/photo-1556228720-195a672e8a03?w=1200';
const FALLBACK_LIP =
  'https://images.unsplash.com/photo-1586495777744-4413f21062fa?w=1200';

export const DECORATION_PRESETS: DecorationTemplatePreset[] = [
  {
    id: 'streetwear',
    name: 'Streetwear Studio',
    subtitle: 'Đậm chất cá tính · Hero lớn + Lookbook 3 cột',
    themeColor: '#111827',
    buildBlocks: (shopName, products) => {
      const imgs = products.map((p) => p.images?.[0]).filter(Boolean) as string[];
      const hero = imgs[0] ?? FALLBACK_HERO;
      return [
        {
          id: 'blk-sw-hero',
          type: 'HERO_BANNER',
          enabled: true,
          title: 'Banner Streetwear Collection',
          slides: [
            {
              imageUrl: hero,
              headline: `${shopName} · Drop Mới Nhất`,
              caption: 'Form chuẩn Streetwear · Vải Cotton Compact thoáng khí',
              ctaLabel: 'Mua ngay bộ sưu tập',
              targetProductId: products[0]?.id ?? null,
            },
          ],
        },
        {
          id: 'blk-sw-promo',
          type: 'PROMO_HIGHLIGHT',
          enabled: true,
          title: 'Voucher Độc Quyền Của Shop',
          subtitle: 'Lưu mã giảm giá để áp dụng ngay ở bước thanh toán',
        },
        {
          id: 'blk-sw-lookbook',
          type: 'LOOKBOOK_GRID',
          enabled: true,
          title: 'Phong Cách Mix & Match',
          tiles: [
            { imageUrl: imgs[0] ?? hero, label: 'Áo Thun / Polo', targetSubCategory: 'Áo' },
            { imageUrl: imgs[1] ?? hero, label: 'Hoodie & Áo Nỉ', targetSubCategory: 'Hoodie' },
            { imageUrl: imgs[2] ?? hero, label: 'Quần Short / Jeans', targetSubCategory: 'Quần Jeans' },
          ],
        },
        {
          id: 'blk-sw-col',
          type: 'PRODUCT_COLLECTION',
          enabled: true,
          title: 'Sản phẩm bán chạy & Tin cậy cao',
          selectionMode: 'TOP_TRUSTED',
          productIds: products.slice(0, 4).map((p) => p.id),
          limit: 4,
        },
      ];
    },
  },
  {
    id: 'skincare_med',
    name: 'Skincare Y Khoa',
    subtitle: 'Tối giản xanh dương tin cậy · Nhấn mạnh Khiên & Thành phần',
    themeColor: '#0284c7',
    buildBlocks: (shopName, products) => {
      const imgs = products.map((p) => p.images?.[0]).filter(Boolean) as string[];
      const hero = imgs[0] ?? FALLBACK_SKIN;
      return [
        {
          id: 'blk-sk-hero',
          type: 'HERO_BANNER',
          enabled: true,
          title: 'Banner Dược Mỹ Phẩm',
          slides: [
            {
              imageUrl: hero,
              headline: `${shopName} · Chuẩn Da Liễu`,
              caption: 'Công thức dịu nhẹ, kiểm chứng từ đánh giá người mua thật',
              ctaLabel: 'Chọn chu trình dưỡng da',
              targetProductId: products[0]?.id ?? null,
            },
          ],
        },
        {
          id: 'blk-sk-promo',
          type: 'PROMO_HIGHLIGHT',
          enabled: true,
          title: 'Ưu Đãi & Quà Tặng Dược Mỹ Phẩm',
        },
        {
          id: 'blk-sk-col',
          type: 'PRODUCT_COLLECTION',
          enabled: true,
          title: 'Top Serum & Kem Dưỡng Phục Hồi',
          selectionMode: 'TOP_TRUSTED',
          productIds: products.slice(0, 4).map((p) => p.id),
          limit: 4,
        },
        {
          id: 'blk-sk-story',
          type: 'BRAND_STORY',
          enabled: true,
          title: 'Cam Kết Minh Bạch & An Toàn Làn Da',
          storyImageUrl: imgs[1] ?? hero,
          storyBody:
            '100% sản phẩm nhập chính ngạch có tem phụ tiếng Việt, lọc đánh giá seeding bằng AI để bảo vệ làn da nhạy cảm.',
          highlights: [
            '100% Chính Hãng Mall',
            'Cảnh báo Khiên Da Nhạy Cảm',
            'Giao Hỏa Tốc 2H Nội Thành',
          ],
        },
      ];
    },
  },
  {
    id: 'beauty_editorial',
    name: 'Beauty Editorial',
    subtitle: 'Sang trọng Rose-Crimson · Tôn vinh BST Son & Sắc Đẹp',
    themeColor: '#be123c',
    buildBlocks: (shopName, products) => {
      const imgs = products.map((p) => p.images?.[0]).filter(Boolean) as string[];
      const hero = imgs[0] ?? FALLBACK_LIP;
      return [
        {
          id: 'blk-be-hero',
          type: 'HERO_BANNER',
          enabled: true,
          title: 'Beauty Spotlight Banner',
          slides: [
            {
              imageUrl: hero,
              headline: `${shopName} · Atelier Sắc Đẹp`,
              caption: 'Bảng màu thời thượng · Tư vấn chọn tông màu chuẩn AI',
              ctaLabel: 'Khám phá ngay',
              targetProductId: products[0]?.id ?? null,
            },
          ],
        },
        {
          id: 'blk-be-lookbook',
          type: 'LOOKBOOK_GRID',
          enabled: true,
          title: 'Bảng Màu & Dòng Chủ Lực',
          tiles: [
            { imageUrl: imgs[0] ?? hero, label: 'Trang điểm môi', targetSubCategory: 'Trang điểm' },
            { imageUrl: imgs[1] ?? hero, label: 'Chăm sóc da mặt', targetSubCategory: 'Chăm sóc da mặt' },
          ],
        },
        {
          id: 'blk-be-col',
          type: 'PRODUCT_COLLECTION',
          enabled: true,
          title: 'Bán Chạy Nhất Tháng',
          selectionMode: 'BEST_PRICE',
          productIds: products.slice(0, 4).map((p) => p.id),
          limit: 4,
        },
        {
          id: 'blk-be-promo',
          type: 'PROMO_HIGHLIGHT',
          enabled: true,
          title: 'Ưu Đãi Thành Viên & Mã Giảm Giá',
        },
      ];
    },
  },
];
