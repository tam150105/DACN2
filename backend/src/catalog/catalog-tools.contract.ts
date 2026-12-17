import { BadRequestException } from '@nestjs/common';
import { CatalogToolsService } from './catalog-tools.service';
import { SKIN_TYPES, BEAUTY_CONCERNS } from './cosmetic-details';

// Responses API function schema. All fields required; nullable means optional.
export const catalogTools = [
  { type: 'function', name: 'search_catalog', strict: true,
    description: 'Tìm sản phẩm đang bán theo tên, ngành, ngân sách VND và tồn kho. Không dùng để kết luận xu hướng thị trường.',
    parameters: { type: 'object', additionalProperties: false,
      properties: {
        q: { type: ['string', 'null'], maxLength: 120 },
        industry: { type: ['string', 'null'], enum: ['fashion', 'beauty', null] },
        minPrice: { type: ['integer', 'null'], minimum: 0, maximum: 1_000_000_000 },
        maxPrice: { type: ['integer', 'null'], minimum: 0, maximum: 1_000_000_000 },
        inStock: { type: ['boolean', 'null'] },
        limit: { type: ['integer', 'null'], minimum: 1, maximum: 20 },
        skinType: { type: ['string', 'null'], enum: [...SKIN_TYPES, null] },
        concern: { type: ['string', 'null'], enum: [...BEAUTY_CONCERNS, null] },
      }, required: ['q', 'industry', 'minPrice', 'maxPrice', 'inStock', 'limit', 'skinType', 'concern'] } },
  { type: 'function', name: 'get_product_details', strict: true,
    description: 'Tra thành phần đầy đủ, cách dùng, lưu ý và nguồn thông tin sản phẩm. Không suy ra an toàn từ thông tin còn thiếu.',
    parameters: { type: 'object', additionalProperties: false, properties: { productId: { type: 'string' } }, required: ['productId'] } },
  { type: 'function', name: 'get_product_availability', strict: true,
    description: 'Tra giá/tồn kho hiện tại. Nếu requiresVariantSelection=true, hỏi lại màu/size, không suy đoán SKU.',
    parameters: { type: 'object', additionalProperties: false,
      properties: { productId: { type: 'string' }, variantId: { type: ['string', 'null'] } },
      required: ['productId', 'variantId'] } },
] as const;

export async function executeCatalogTool(service: CatalogToolsService, name: string, input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BadRequestException('Đối số tool phải là object.');
  const args = input as Record<string, unknown>;
  if (name === 'search_catalog') {
    return service.search(Object.fromEntries(Object.entries(args).map(([key, value]) => [key, value === null ? undefined : value])));
  }
  if (name === 'get_product_details') {
    if (Object.keys(args).some(key => key !== 'productId') || typeof args.productId !== 'string') throw new BadRequestException('ID sản phẩm không hợp lệ.');
    return service.details(args.productId);
  }
  if (name === 'get_product_availability') {
    if (Object.keys(args).some(key => !['productId', 'variantId'].includes(key)) || typeof args.productId !== 'string' ||
      (args.variantId !== null && args.variantId !== undefined && typeof args.variantId !== 'string')) throw new BadRequestException('Đối số tra SKU không hợp lệ.');
    return service.availability(args.productId, args.variantId == null ? undefined : args.variantId as string);
  }
  throw new BadRequestException('Tool không được phép.');
}
