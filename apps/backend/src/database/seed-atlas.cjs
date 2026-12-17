const crypto = require('crypto');
const dns = require('dns');
const fs = require('fs');
const path = require('path');

// Use public DNS to ensure Windows Node.js c-ares resolves SRV records reliably
dns.setServers(['8.8.8.8', '1.1.1.1']);

// Load root .env if present
const rootEnvPath = path.resolve(__dirname, '../../../../.env');
if (fs.existsSync(rootEnvPath)) {
  for (const line of fs.readFileSync(rootEnvPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
      if (process.env[k] === undefined) process.env[k] = v;
    }
  }
}

const mongoose = require(path.resolve(__dirname, '../../node_modules/mongoose'));

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/dacn2_marketplace';
const DEMO_PASSWORD = 'Password123!';

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

const AddressSchema = new mongoose.Schema({
  recipientName: { type: String, required: true },
  phone: { type: String, required: true },
  province: { type: String, required: true },
  district: { type: String, required: true },
  ward: { type: String, required: true },
  streetAddress: { type: String, required: true },
  isDefault: { type: Boolean, default: false },
}, { _id: false });

const UserSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  fullName: { type: String, required: true },
  phone: { type: String, default: null },
  role: { type: String, enum: ['BUYER', 'SELLER', 'ADMIN'], default: 'BUYER' },
  status: { type: String, enum: ['ACTIVE', 'BANNED'], default: 'ACTIVE' },
  addresses: { type: [AddressSchema], default: [] },
}, { timestamps: true });

const ShopSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  ownerId: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  description: { type: String, default: null },
  pickupAddress: { type: AddressSchema, default: null },
  policyAndPromotions: { type: String, required: true },
  status: { type: String, enum: ['ACTIVE', 'INACTIVE', 'SUSPENDED'], default: 'ACTIVE' },
}, { timestamps: true });

const ProductVariantSchema = new mongoose.Schema({
  id: { type: String, required: true },
  skuCode: { type: String, required: true },
  attributes: { type: Object, default: {} },
  sellingPrice: { type: Number, required: true },
  stock: { type: Number, required: true, default: 0 },
  version: { type: Number, required: true, default: 1 },
}, { _id: false });

const ProductSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  shopId: { type: String, required: true, index: true },
  shopName: { type: String, required: true },
  category: { type: String, enum: ['FASHION', 'LIPSTICK', 'SKINCARE'], required: true, index: true },
  name: { type: String, required: true },
  description: { type: String, required: true },
  images: { type: [String], default: [] },
  weightGrams: { type: Number, default: 200 },
  policyAndPromotions: { type: String, required: true },
  status: { type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE', index: true },
  version: { type: Number, required: true, default: 1 },
  reviewSummary: {
    type: Object,
    default: () => ({ reviewCount: 0, avgRating: 0, aspectScores: {} }),
  },
  variants: [ProductVariantSchema],
}, { timestamps: true });

ProductSchema.index({ shopId: 1, 'variants.skuCode': 1 }, { unique: true, sparse: true });

const User = mongoose.model('User', UserSchema, 'users');
const Shop = mongoose.model('Shop', ShopSchema, 'shops');
const Product = mongoose.model('Product', ProductSchema, 'products');

async function seed() {
  console.log('Connecting to MongoDB at:', MONGODB_URI.replace(/:([^@]+)@/, ':***@'));
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  console.log('Connected! Seeding unified UUID foundation data for Sprint 1 (DAC-1)...');

  const commonPasswordHash = hashPassword(DEMO_PASSWORD);

  // 1. Users (UUID v4 strings, real scrypt password hash for Password123!)
  await User.deleteMany({});
  const users = await User.insertMany([
    {
      _id: '00000000-0000-4000-8000-000000000001',
      email: 'seller.fashion@vku.udn.vn',
      passwordHash: commonPasswordHash,
      fullName: 'Chủ Shop Thời Trang A',
      phone: '0905111001',
      role: 'SELLER',
      status: 'ACTIVE',
      addresses: [],
    },
    {
      _id: '00000000-0000-4000-8000-000000000002',
      email: 'seller.beauty@vku.udn.vn',
      passwordHash: commonPasswordHash,
      fullName: 'Chủ Shop Mỹ Phẩm B',
      phone: '0905111002',
      role: 'SELLER',
      status: 'ACTIVE',
      addresses: [],
    },
    {
      _id: '00000000-0000-4000-8000-000000000003',
      email: 'buyer.demo@vku.udn.vn',
      passwordHash: commonPasswordHash,
      fullName: 'Người mua hàng Demo',
      phone: '0905111003',
      role: 'BUYER',
      status: 'ACTIVE',
      addresses: [
        {
          recipientName: 'Người mua hàng Demo',
          phone: '0905111003',
          province: 'Đà Nẵng',
          district: 'Ngũ Hành Sơn',
          ward: 'Hòa Quý',
          streetAddress: '470 Trần Đại Nghĩa',
          isDefault: true,
        },
      ],
    },
    {
      _id: '00000000-0000-4000-8000-000000000004',
      email: 'admin@vku.udn.vn',
      passwordHash: commonPasswordHash,
      fullName: 'Quản trị viên VKU',
      phone: '0905111004',
      role: 'ADMIN',
      status: 'ACTIVE',
      addresses: [],
    },
  ]);
  console.log(`- Seeded ${users.length} users (demo password: ${DEMO_PASSWORD}).`);

  // 2. Shops
  await Shop.deleteMany({});
  const shops = await Shop.insertMany([
    {
      _id: 'aaaa1111-1111-4111-8111-111111111111',
      ownerId: '00000000-0000-4000-8000-000000000001',
      name: 'Shop Thời Trang A (Việt Hàn Style)',
      description: 'Chuyên thời trang phong cách trẻ trung, chất liệu cotton cao cấp.',
      pickupAddress: {
        recipientName: 'Kho Việt Hàn Style',
        phone: '0905111001',
        province: 'Đà Nẵng',
        district: 'Hải Châu',
        ward: 'Thạch Thang',
        streetAddress: '12 Lê Duẩn',
        isDefault: true,
      },
      policyAndPromotions: 'Giảm 10% cho đơn từ 300.000đ. Đổi size miễn phí trong 7 ngày nếu còn nguyên tem mác. Không có chương trình đồng giá 1.000đ.',
      status: 'ACTIVE',
    },
    {
      _id: 'bbbb2222-2222-4222-8222-222222222222',
      ownerId: '00000000-0000-4000-8000-000000000002',
      name: 'Shop Mỹ Phẩm B (Glow Beauty)',
      description: 'Mỹ phẩm chính hãng, chăm sóc sắc đẹp và làn da chuẩn Hàn.',
      pickupAddress: {
        recipientName: 'Kho Glow Beauty',
        phone: '0905111002',
        province: 'TP. Hồ Chí Minh',
        district: 'Quận 1',
        ward: 'Bến Nghé',
        streetAddress: '88 Nguyễn Huệ',
        isDefault: true,
      },
      policyAndPromotions: 'Tặng kèm 1 bông tẩy trang mini cho đơn từ 250.000đ. Cam kết hàng chính hãng 100%.',
      status: 'ACTIVE',
    },
  ]);
  console.log(`- Seeded ${shops.length} shops.`);

  // 3. Products (3 ACTIVE + 1 INACTIVE for leak/visibility testing)
  await Product.deleteMany({});
  const products = await Product.insertMany([
    {
      _id: '11111111-1111-4111-8111-111111111101',
      shopId: 'aaaa1111-1111-4111-8111-111111111111',
      shopName: 'Shop Thời Trang A (Việt Hàn Style)',
      category: 'FASHION',
      name: 'Áo Thun Cotton Compact Form Rộng',
      description: 'Áo thun 100% cotton thoáng mát, giữ form tốt sau nhiều lần giặt.',
      images: ['https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800'],
      weightGrams: 250,
      policyAndPromotions: 'Giảm 10% cho đơn từ 300.000đ. Đổi size miễn phí trong 7 ngày nếu còn nguyên tem mác. Không có chương trình đồng giá 1.000đ.',
      status: 'ACTIVE',
      version: 1,
      reviewSummary: { reviewCount: 0, avgRating: 0, aspectScores: {} },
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
      _id: '11111111-2222-4222-8222-222222222201',
      shopId: 'bbbb2222-2222-4222-8222-222222222222',
      shopName: 'Shop Mỹ Phẩm B (Glow Beauty)',
      category: 'LIPSTICK',
      name: 'Son Kem Lì Nhung Mịn Velvet Tint',
      description: 'Son kem lì lên màu chuẩn, lâu trôi 6-8 tiếng, không gây khô môi.',
      images: ['https://images.unsplash.com/photo-1586495777744-4413f21062fa?w=800'],
      weightGrams: 80,
      policyAndPromotions: 'Tặng kèm 1 bông tẩy trang mini cho đơn từ 250.000đ. Cam kết hàng chính hãng 100%.',
      status: 'ACTIVE',
      version: 1,
      reviewSummary: { reviewCount: 0, avgRating: 0, aspectScores: {} },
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
      _id: '11111111-3333-4333-8333-333333333301',
      shopId: 'bbbb2222-2222-4222-8222-222222222222',
      shopName: 'Shop Mỹ Phẩm B (Glow Beauty)',
      category: 'SKINCARE',
      name: 'Serum Cấp Ẩm Phục Hồi Da B5 + HA',
      description: 'Tinh chất cấp ẩm sâu, làm dịu da nhạy cảm, thấm nhanh không nhờn rít.',
      images: ['https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=800'],
      weightGrams: 150,
      policyAndPromotions: 'Giảm 15.000đ khi mua kèm kem dưỡng. Hỗ trợ tư vấn loại da miễn phí.',
      status: 'ACTIVE',
      version: 1,
      reviewSummary: { reviewCount: 0, avgRating: 0, aspectScores: {} },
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
      _id: '11111111-1111-4111-8111-111111111199',
      shopId: 'aaaa1111-1111-4111-8111-111111111111',
      shopName: 'Shop Thời Trang A (Việt Hàn Style)',
      category: 'FASHION',
      name: 'Áo Khoác Mẫu Thử Nội Bộ (Đã Ẩn)',
      description: 'Sản phẩm đang ẩn không được xuất hiện trên Public Catalog hay AI Harness.',
      images: [],
      weightGrams: 400,
      policyAndPromotions: 'Không áp dụng khuyến mãi.',
      status: 'INACTIVE',
      version: 1,
      reviewSummary: { reviewCount: 0, avgRating: 0, aspectScores: {} },
      variants: [
        {
          id: '22222222-1111-4111-8111-111111111199',
          skuCode: 'AO-KHOAC-AN-XL',
          attributes: { color: 'Xám', size: 'XL' },
          sellingPrice: 450000,
          stock: 5,
          version: 1,
        },
      ],
    },
  ]);
  await Product.syncIndexes();
  console.log(`- Seeded ${products.length} products (3 ACTIVE + 1 INACTIVE) & synced indexes.`);

  console.log('\n>>> DAC-1 FOUNDATION SEED COMPLETED SUCCESSFULLY!');
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
