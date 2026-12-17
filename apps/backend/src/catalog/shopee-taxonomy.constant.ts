import { ProductCategory, TargetGender } from '../common/dto/sku-response.dto';

export interface CategoryTreeNode {
  slug: string;
  name: string;
  aiCategory: ProductCategory;
  aiCategories: ProductCategory[];
  targetGender: TargetGender;
  order: number;
  subCategories: Array<{
    slug: string;
    name: string;
    productCount?: number;
  }>;
  productCount?: number;
}

/**
 * Shopee-aligned 3-root hierarchical category taxonomy for DACN2:
 *   1. Thời Trang Nam (21 sub-categories)
 *   2. Thời Trang Nữ (21 sub-categories)
 *   3. Sắc Đẹp (11 sub-categories)
 * Preserves `aiCategory` (`FASHION` | `LIPSTICK` | `SKINCARE`) on every Product for 100%
 * compatibility with BamiBERT v3 ABSA, Smart SKU Shield, and Same-Category Comparison (`D-043`).
 */
export const SHOPEE_CATEGORY_TREE: readonly CategoryTreeNode[] = [
  {
    slug: 'thoi-trang-nam',
    name: 'Thời Trang Nam',
    aiCategory: 'FASHION',
    aiCategories: ['FASHION'],
    targetGender: 'MALE',
    order: 1,
    subCategories: [
      { slug: 'ao-khoac-nam', name: 'Áo Khoác' },
      { slug: 'ao-vest-blazer-nam', name: 'Áo Vest và Blazer' },
      { slug: 'ao-hoodie-len-ni-nam', name: 'Áo Hoodie, Áo Len & Áo Nỉ' },
      { slug: 'quan-jeans-nam', name: 'Quần Jeans' },
      { slug: 'quan-dai-quan-au-nam', name: 'Quần Dài/Quần Âu' },
      { slug: 'quan-short-nam', name: 'Quần Short' },
      { slug: 'ao-nam', name: 'Áo' },
      { slug: 'ao-ba-lo-nam', name: 'Áo Ba Lỗ' },
      { slug: 'do-lot-nam', name: 'Đồ Lót' },
      { slug: 'do-ngu-nam', name: 'Đồ Ngủ' },
      { slug: 'do-bo-nam', name: 'Đồ Bộ' },
      { slug: 'vo-tat-nam', name: 'Vớ/Tất' },
      { slug: 'trang-phuc-truyen-thong-nam', name: 'Trang Phục Truyền Thống' },
      { slug: 'do-hoa-trang-nam', name: 'Đồ Hóa Trang' },
      { slug: 'trang-phuc-nganh-nghe-nam', name: 'Trang Phục Ngành Nghề' },
      { slug: 'trang-suc-nam', name: 'Trang Sức Nam' },
      { slug: 'kinh-mat-nam', name: 'Kính Mắt Nam' },
      { slug: 'that-lung-nam', name: 'Thắt Lưng Nam' },
      { slug: 'ca-vat-no-co', name: 'Cà vạt & Nơ cổ' },
      { slug: 'phu-kien-nam', name: 'Phụ Kiện Nam' },
      { slug: 'khac-nam', name: 'Khác' },
    ],
  },
  {
    slug: 'thoi-trang-nu',
    name: 'Thời Trang Nữ',
    aiCategory: 'FASHION',
    aiCategories: ['FASHION'],
    targetGender: 'FEMALE',
    order: 2,
    subCategories: [
      { slug: 'quan-nu', name: 'Quần' },
      { slug: 'quan-dui-nu', name: 'Quần đùi' },
      { slug: 'chan-vay', name: 'Chân váy' },
      { slug: 'quan-jeans-nu', name: 'Quần jeans' },
      { slug: 'dam-vay', name: 'Đầm/Váy' },
      { slug: 'vay-cuoi', name: 'Váy cưới' },
      { slug: 'do-lien-than', name: 'Đồ liền thân' },
      { slug: 'ao-khoac-choang-vest-nu', name: 'Áo khoác, Áo choàng & Vest' },
      { slug: 'ao-len-cardigan-nu', name: 'Áo len & Cardigan' },
      { slug: 'hoodie-ao-ni-nu', name: 'Hoodie và Áo nỉ' },
      { slug: 'bo-nu', name: 'Bộ' },
      { slug: 'do-lot-nu', name: 'Đồ lót' },
      { slug: 'do-ngu-nu', name: 'Đồ ngủ' },
      { slug: 'ao-nu', name: 'Áo' },
      { slug: 'do-tap-nu', name: 'Đồ tập' },
      { slug: 'do-bau', name: 'Đồ Bầu' },
      { slug: 'do-truyen-thong-nu', name: 'Đồ truyền thống' },
      { slug: 'do-hoa-trang-nu', name: 'Đồ hóa trang' },
      { slug: 'vai', name: 'Vải' },
      { slug: 'vo-tat-nu', name: 'Vớ/ Tất' },
      { slug: 'khac-nu', name: 'Khác' },
    ],
  },
  {
    slug: 'sac-dep',
    name: 'Sắc Đẹp',
    aiCategory: 'SKINCARE',
    aiCategories: ['LIPSTICK', 'SKINCARE'],
    targetGender: 'UNISEX',
    order: 3,
    subCategories: [
      { slug: 'cham-soc-da-mat', name: 'Chăm sóc da mặt' },
      { slug: 'tam-cham-soc-co-the', name: 'Tắm & chăm sóc cơ thể' },
      { slug: 'trang-diem', name: 'Trang điểm' },
      { slug: 'cham-soc-toc', name: 'Chăm sóc tóc' },
      { slug: 'dung-cu-phu-kien-lam-dep', name: 'Dụng cụ & Phụ kiện Làm đẹp' },
      { slug: 've-sinh-rang-mieng', name: 'Vệ sinh răng miệng' },
      { slug: 'nuoc-hoa', name: 'Nước hoa' },
      { slug: 'cham-soc-nam-gioi', name: 'Chăm sóc nam giới' },
      { slug: 'cham-soc-phu-nu', name: 'Chăm sóc phụ nữ' },
      { slug: 'bo-san-pham-lam-dep', name: 'Bộ sản phẩm làm đẹp' },
      { slug: 'khac-sac-dep', name: 'Khác' },
    ],
  },
];

/**
 * Normalizes equivalent Men/Women subcategory names for cross-matching Unisex products
 * (e.g. a Unisex Hoodie filed under "Áo Hoodie, Áo Len & Áo Nỉ" also matches Women's "Hoodie và Áo nỉ").
 */
export const SUBCATEGORY_EQUIVALENT_GROUPS: readonly (readonly string[])[] = [
  ['Áo Hoodie, Áo Len & Áo Nỉ', 'Hoodie và Áo nỉ', 'Áo len & Cardigan'],
  ['Quần Jeans', 'Quần jeans'],
  ['Đồ Bộ', 'Bộ'],
  ['Áo', 'Áo thun', 'Áo sơ mi'],
  ['Đồ Lót', 'Đồ lót'],
  ['Đồ Ngủ', 'Đồ ngủ'],
  ['Vớ/Tất', 'Vớ/ Tất'],
  ['Phụ Kiện Nam', 'Phụ kiện', 'Khác'],
  ['Áo Khoác', 'Áo khoác, Áo choàng & Vest'],
  ['Dụng cụ & Phụ kiện Làm đẹp', 'Dụng Cụ Làm Đẹp'],
  ['Bộ sản phẩm làm đẹp', 'Bộ Trang Điểm', 'Bộ Chăm Sóc Da'],
  ['Trang điểm', 'Trang Điểm Môi', 'Trang Điểm Mặt', 'Trang Điểm Mắt'],
  [
    'Chăm sóc da mặt',
    'Chăm Sóc Da Mặt',
    'Sữa Rửa Mặt & Tẩy Trang',
    'Kem Dưỡng & Phục Hồi',
    'Đặc Trị Mụn',
    'Serum & Tinh Chất',
  ],
];

export function subCategoryMatches(
  productSubCategory: string | undefined,
  filterSubCategory: string,
): boolean {
  if (!productSubCategory) return false;
  const prodNorm = productSubCategory.trim().toLowerCase();
  const filterNorm = filterSubCategory.trim().toLowerCase();
  if (prodNorm === filterNorm) return true;

  for (const group of SUBCATEGORY_EQUIVALENT_GROUPS) {
    const lowGroup = group.map((g) => g.toLowerCase());
    if (lowGroup.includes(prodNorm) && lowGroup.includes(filterNorm)) {
      return true;
    }
  }
  return false;
}

export function inferDefaultTaxonomy(
  category: ProductCategory,
  name: string,
  targetGender?: TargetGender,
): {
  targetGender: TargetGender;
  subCategory: string;
  categoryPath: string[];
} {
  const low = name.normalize('NFC').toLowerCase();

  if (category === 'FASHION') {
    const gender: TargetGender =
      targetGender ??
      (low.includes('nữ') && !low.includes('nam')
        ? 'FEMALE'
        : low.includes('nam') && !low.includes('nữ')
          ? 'MALE'
          : 'UNISEX');
    const rootLabel = gender === 'FEMALE' ? 'Thời Trang Nữ' : 'Thời Trang Nam';

    if (low.includes('quần lót') || low.includes('sịp') || low.includes('boxer')) {
      return {
        targetGender: gender,
        subCategory: gender === 'FEMALE' ? 'Đồ lót' : 'Đồ Lót',
        categoryPath: [rootLabel, gender === 'FEMALE' ? 'Đồ lót' : 'Đồ Lót', 'Quần Lót'],
      };
    }
    if (low.includes('quần jean') || low.includes('denim')) {
      return {
        targetGender: gender,
        subCategory: gender === 'FEMALE' ? 'Quần jeans' : 'Quần Jeans',
        categoryPath: [rootLabel, gender === 'FEMALE' ? 'Quần jeans' : 'Quần Jeans', 'Quần Jeans Ống Rộng'],
      };
    }
    if (low.includes('set ') || low.includes('đồ bộ')) {
      return {
        targetGender: gender,
        subCategory: gender === 'FEMALE' ? 'Bộ' : 'Đồ Bộ',
        categoryPath: [rootLabel, gender === 'FEMALE' ? 'Bộ' : 'Đồ Bộ', 'Set Nỉ Hoodie'],
      };
    }
    if (
      low.includes('hoodie') ||
      low.includes('sweater') ||
      low.includes('áo nỉ') ||
      low.includes('giữ nhiệt')
    ) {
      const sub =
        gender === 'FEMALE' ? 'Hoodie và Áo nỉ' : 'Áo Hoodie, Áo Len & Áo Nỉ';
      const leaf = low.includes('hoodie')
        ? 'Áo Hoodie'
        : low.includes('giữ nhiệt')
          ? 'Áo Giữ Nhiệt'
          : 'Áo Nỉ';
      return {
        targetGender: gender,
        subCategory: sub,
        categoryPath: [rootLabel, sub, leaf],
      };
    }
    if (low.includes('áo khoác') || low.includes('jacket') || low.includes('bomber')) {
      const sub =
        gender === 'FEMALE' ? 'Áo khoác, Áo choàng & Vest' : 'Áo Khoác';
      return {
        targetGender: gender,
        subCategory: sub,
        categoryPath: [rootLabel, sub, 'Áo Khoác'],
      };
    }
    if (low.includes('balo') || low.includes('backpack')) {
      return {
        targetGender: gender,
        subCategory: 'Phụ Kiện Nam',
        categoryPath: [rootLabel, 'Phụ Kiện Nam', 'Balo & Túi'],
      };
    }
    if (low.includes('túi giấy')) {
      return {
        targetGender: gender,
        subCategory: 'Khác',
        categoryPath: [rootLabel, 'Khác', 'Túi Giấy'],
      };
    }
    if (low.includes('váy') || low.includes('đầm')) {
      return {
        targetGender: 'FEMALE',
        subCategory: 'Đầm/Váy',
        categoryPath: ['Thời Trang Nữ', 'Đầm/Váy', 'Váy'],
      };
    }
    return {
      targetGender: gender,
      subCategory: 'Áo',
      categoryPath: [rootLabel, 'Áo', 'Áo Thun'],
    };
  }

  if (category === 'LIPSTICK') {
    const gender: TargetGender = targetGender ?? 'FEMALE';
    if (low.includes('cọ trang điểm') || low.includes('bộ cọ')) {
      return {
        targetGender: gender,
        subCategory: 'Dụng cụ & Phụ kiện Làm đẹp',
        categoryPath: ['Sắc Đẹp', 'Dụng cụ & Phụ kiện Làm đẹp', 'Cọ trang điểm'],
      };
    }
    if (low.includes('combo')) {
      return {
        targetGender: gender,
        subCategory: 'Bộ sản phẩm làm đẹp',
        categoryPath: ['Sắc Đẹp', 'Bộ sản phẩm làm đẹp', 'Bộ trang điểm'],
      };
    }
    if (low.includes('son')) {
      return {
        targetGender: gender,
        subCategory: 'Trang điểm',
        categoryPath: ['Sắc Đẹp', 'Trang điểm', 'Trang điểm môi'],
      };
    }
    if (low.includes('phấn mắt') || low.includes('kẻ mắt') || low.includes('eyeliner')) {
      return {
        targetGender: gender,
        subCategory: 'Trang điểm',
        categoryPath: ['Sắc Đẹp', 'Trang điểm', 'Trang điểm mắt'],
      };
    }
    return {
      targetGender: gender,
      subCategory: 'Trang điểm',
      categoryPath: ['Sắc Đẹp', 'Trang điểm', 'Trang điểm mặt'],
    };
  }

  // SKINCARE (under Sắc Đẹp)
  const gender: TargetGender = targetGender ?? 'UNISEX';
  if (low.includes('bộ đôi') || low.includes('bộ kem')) {
    return {
      targetGender: gender,
      subCategory: 'Bộ sản phẩm làm đẹp',
      categoryPath: ['Sắc Đẹp', 'Bộ sản phẩm làm đẹp', 'Bộ chăm sóc da'],
    };
  }
  if (low.includes('rửa mặt') || low.includes('tẩy trang') || low.includes('micellar') || low.includes('foaming')) {
    return {
      targetGender: gender,
      subCategory: 'Chăm sóc da mặt',
      categoryPath: ['Sắc Đẹp', 'Chăm sóc da mặt', 'Sữa rửa mặt & Tẩy trang'],
    };
  }
  if (low.includes('serum') || low.includes('tinh chất')) {
    return {
      targetGender: gender,
      subCategory: 'Chăm sóc da mặt',
      categoryPath: ['Sắc Đẹp', 'Chăm sóc da mặt', 'Serum & Tinh chất'],
    };
  }
  if (low.includes('mụn') || low.includes('duo+') || low.includes('dán mụn')) {
    return {
      targetGender: gender,
      subCategory: 'Chăm sóc da mặt',
      categoryPath: ['Sắc Đẹp', 'Chăm sóc da mặt', 'Đặc trị mụn'],
    };
  }
  return {
    targetGender: gender,
    subCategory: 'Chăm sóc da mặt',
    categoryPath: ['Sắc Đẹp', 'Chăm sóc da mặt', 'Kem dưỡng & Phục hồi'],
  };
}
