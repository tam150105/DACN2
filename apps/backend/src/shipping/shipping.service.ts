import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AddressDto } from '../common/dto/sku-response.dto';
import { IN_MEMORY_SHOPS } from '../database/in-memory-store';
import { ShippingZone } from '../database/schemas/order.schema';
import { ShopDocument, ShopModel } from '../database/schemas/user-shop.schema';
import {
  SHOPEE_EXPRESS_2H_CONFIG,
  calculateExpress2hShippingFee,
  calculateStandardShippingFee,
  computeBillableWeightGrams,
  normalizeProvinceName,
  resolveShippingZone,
} from './vn-provinces.constant';

export interface PlacePredictionDto {
  placeId: string;
  description: string;
  mainText: string;
  secondaryText: string;
  province: string;
  source: 'GOONG' | 'FALLBACK';
}

export interface GeocodeResultDto {
  placeId: string;
  addressLine: string;
  province: string;
  district: string;
  ward: string;
  lat: number;
  lng: number;
  source: 'GOONG' | 'FALLBACK';
}

export interface ShippingQuoteShopInputDto {
  shopId: string;
  totalWeightGrams: number;
  dimensionsCm?: { length: number; width: number; height: number } | null;
}

export interface ShippingQuoteRequestDto {
  destinationAddress: {
    province: string;
    addressLine?: string;
    lat?: number | null;
    lng?: number | null;
  };
  shopItems: ShippingQuoteShopInputDto[];
}

export interface ShopShippingQuoteDto {
  shopId: string;
  shopName: string;
  pickupAddress: {
    addressLine: string;
    province: string;
    lat: number;
    lng: number;
  };
  shippingZone: ShippingZone;
  actualWeightGrams: number;
  billableWeightGrams: number;
  distanceKm: number;
  durationMinutes: number;
  routePolyline: string;
  routeSource: 'GOONG' | 'FALLBACK';
  routeGeometrySource: 'GOONG' | 'GRAPHHOPPER' | 'ESTIMATE';
  routeDistanceKm?: number;
  channels: {
    STANDARD: {
      channel: 'STANDARD';
      label: string;
      eligible: true;
      fee: number;
      estimatedDays: string;
    };
    EXPRESS_2H: {
      channel: 'EXPRESS_2H';
      label: string;
      eligible: boolean;
      fee: number | null;
      estimatedMinutes: number | null;
      ineligibleReason: string | null;
    };
  };
}

interface RoadGeometry {
  routePolyline: string;
  routeGeometrySource: 'GOONG' | 'GRAPHHOPPER';
  routeDistanceKm?: number;
}

export interface ShippingQuoteResponseDto {
  destinationAddress: {
    province: string;
    addressLine: string;
    lat: number;
    lng: number;
  };
  quotes: ShopShippingQuoteDto[];
}

interface FallbackPlaceRecord {
  placeId: string;
  mainText: string;
  secondaryText: string;
  addressLine: string;
  province: string;
  district: string;
  ward: string;
  lat: number;
  lng: number;
}

const FALLBACK_PLACES: FallbackPlaceRecord[] = [
  {
    placeId: 'fallback-dn-vku',
    mainText: '470 Trần Đại Nghĩa, Đại học CNTT & TT Việt - Hàn (VKU)',
    secondaryText: 'Hòa Quý, Ngũ Hành Sơn, Đà Nẵng',
    addressLine: '470 Trần Đại Nghĩa, Hòa Quý, Ngũ Hành Sơn, Đà Nẵng',
    province: 'Đà Nẵng',
    district: 'Ngũ Hành Sơn',
    ward: 'Hòa Quý',
    lat: 15.97526,
    lng: 108.253227,
  },
  {
    placeId: 'fallback-dn-cau-rong',
    mainText: 'Cầu Rồng, Đường Nguyễn Văn Linh',
    secondaryText: 'Phước Ninh, Hải Châu, Đà Nẵng',
    addressLine: '02 Nguyễn Văn Linh, Phước Ninh, Hải Châu, Đà Nẵng',
    province: 'Đà Nẵng',
    district: 'Hải Châu',
    ward: 'Phước Ninh',
    lat: 16.061102,
    lng: 108.227585,
  },
  {
    placeId: 'fallback-dn-lien-chieu',
    mainText: '54 Nguyễn Lương Bằng, Đại học Bách Khoa Đà Nẵng',
    secondaryText: 'Hòa Khánh Bắc, Liên Chiểu, Đà Nẵng',
    addressLine: '54 Nguyễn Lương Bằng, Hòa Khánh Bắc, Liên Chiểu, Đà Nẵng',
    province: 'Đà Nẵng',
    district: 'Liên Chiểu',
    ward: 'Hòa Khánh Bắc',
    lat: 16.073801,
    lng: 108.149914,
  },
  {
    placeId: 'fallback-dn-ba-na',
    mainText: 'Khu du lịch Bà Nà Hills, Hòa Ninh',
    secondaryText: 'Hòa Ninh, Hòa Vang, Đà Nẵng',
    addressLine: 'Thôn An Sơn, Hòa Ninh, Hòa Vang, Đà Nẵng',
    province: 'Đà Nẵng',
    district: 'Hòa Vang',
    ward: 'Hòa Ninh',
    lat: 15.997735,
    lng: 107.988103,
  },
  {
    placeId: 'fallback-hue-center',
    mainText: '01 Lê Lợi, Trung tâm TP. Huế',
    secondaryText: 'Vĩnh Ninh, TP. Huế, Thừa Thiên Huế',
    addressLine: '01 Lê Lợi, Vĩnh Ninh, TP. Huế, Thừa Thiên Huế',
    province: 'Thừa Thiên Huế',
    district: 'TP. Huế',
    ward: 'Vĩnh Ninh',
    lat: 16.463713,
    lng: 107.590866,
  },
  {
    placeId: 'fallback-hcm-q1',
    mainText: '12 Lê Lợi, Bến Nghé, Quận 1',
    secondaryText: 'Quận 1, TP. Hồ Chí Minh',
    addressLine: '12 Lê Lợi, Bến Nghé, Quận 1, TP. Hồ Chí Minh',
    province: 'TP. Hồ Chí Minh',
    district: 'Quận 1',
    ward: 'Bến Nghé',
    lat: 10.773156,
    lng: 106.701092,
  },
  {
    placeId: 'fallback-hcm-q7',
    mainText: '101 Tôn Dật Tiên, Phú Mỹ Hưng, Quận 7',
    secondaryText: 'Tân Phú, Quận 7, TP. Hồ Chí Minh',
    addressLine: '101 Tôn Dật Tiên, Tân Phú, Quận 7, TP. Hồ Chí Minh',
    province: 'TP. Hồ Chí Minh',
    district: 'Quận 7',
    ward: 'Tân Phú',
    lat: 10.728949,
    lng: 106.721911,
  },
  {
    placeId: 'fallback-hn-hoankiem',
    mainText: 'Hồ Hoàn Kiếm, Đinh Tiên Hoàng',
    secondaryText: 'Hàng Trống, Hoàn Kiếm, Hà Nội',
    addressLine: '01 Đinh Tiên Hoàng, Hàng Trống, Hoàn Kiếm, Hà Nội',
    province: 'Hà Nội',
    district: 'Hoàn Kiếm',
    ward: 'Hàng Trống',
    lat: 21.028511,
    lng: 105.854444,
  },
  {
    placeId: 'fallback-ct-ninhkieu',
    mainText: 'Bến Ninh Kiều, Hai Bà Trưng',
    secondaryText: 'Tân An, Ninh Kiều, Cần Thơ',
    addressLine: '106 Hai Bà Trưng, Tân An, Ninh Kiều, Cần Thơ',
    province: 'Cần Thơ',
    district: 'Ninh Kiều',
    ward: 'Tân An',
    lat: 10.034185,
    lng: 105.787582,
  },
];

const DEFAULT_ORIGIN = {
  addressLine: '470 Trần Đại Nghĩa, Hòa Quý, Ngũ Hành Sơn, Đà Nẵng',
  province: 'Đà Nẵng',
  lat: 15.97526,
  lng: 108.253227,
};

function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function encodeSignedNumber(num: number): string {
  let sgnNum = num << 1;
  if (num < 0) {
    sgnNum = ~sgnNum;
  }
  let encoded = '';
  while (sgnNum >= 0x20) {
    encoded += String.fromCharCode((0x20 | (sgnNum & 0x1f)) + 63);
    sgnNum >>= 5;
  }
  encoded += String.fromCharCode(sgnNum + 63);
  return encoded;
}

/**
 * Encodes coordinates into Google/Goong Encoded Polyline format so `OrderRouteMap`
 * can always render a route line even when running offline without GOONG_API_KEY.
 */
function encodeSimplePolyline(points: Array<[number, number]>): string {
  let prevLat = 0;
  let prevLng = 0;
  let result = '';
  for (const [lat, lng] of points) {
    const latE5 = Math.round(lat * 1e5);
    const lngE5 = Math.round(lng * 1e5);
    result += encodeSignedNumber(latE5 - prevLat);
    result += encodeSignedNumber(lngE5 - prevLng);
    prevLat = latE5;
    prevLng = lngE5;
  }
  return result;
}

@Injectable()
export class ShippingService {
  constructor(
    @Optional()
    @InjectModel(ShopModel.name)
    private readonly shopModel?: Model<ShopDocument>,
  ) {}

  private getGoongApiKey(): string {
    return (process.env.GOONG_API_KEY || '').trim();
  }

  private async fetchJson<T>(url: string, timeoutMs = 4000): Promise<T | null> {
    try {
      const res = await fetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) return null;
      return (await res.json()) as T;
    } catch {
      return null;
    }
  }

  private resolveFallbackCoordsForProvince(province: string): {
    lat: number;
    lng: number;
    addressLine: string;
  } {
    const norm = normalizeProvinceName(province);
    const matched = FALLBACK_PLACES.find(
      (p) => normalizeProvinceName(p.province) === norm,
    );
    if (matched) {
      return {
        lat: matched.lat,
        lng: matched.lng,
        addressLine: matched.addressLine,
      };
    }
    return {
      lat: DEFAULT_ORIGIN.lat,
      lng: DEFAULT_ORIGIN.lng,
      addressLine: province,
    };
  }

  async autocompletePlaces(query: string): Promise<{
    predictions: PlacePredictionDto[];
    source: 'GOONG' | 'FALLBACK';
  }> {
    const q = (query ?? '').trim();
    if (!q) {
      return {
        predictions: FALLBACK_PLACES.slice(0, 5).map((p) => ({
          placeId: p.placeId,
          description: p.addressLine,
          mainText: p.mainText,
          secondaryText: p.secondaryText,
          province: p.province,
          source: 'FALLBACK',
        })),
        source: 'FALLBACK',
      };
    }

    const apiKey = this.getGoongApiKey();
    if (apiKey) {
      const url = `https://rsapi.goong.io/Place/AutoComplete?api_key=${encodeURIComponent(
        apiKey,
      )}&input=${encodeURIComponent(q)}&limit=6`;
      const data = await this.fetchJson<{
        predictions?: Array<{
          place_id: string;
          description: string;
          structured_formatting?: {
            main_text?: string;
            secondary_text?: string;
          };
          compound?: { province?: string };
        }>;
      }>(url);

      if (data?.predictions && data.predictions.length > 0) {
        return {
          predictions: data.predictions.map((p) => ({
            placeId: p.place_id,
            description: p.description,
            mainText: p.structured_formatting?.main_text || p.description,
            secondaryText: p.structured_formatting?.secondary_text || '',
            province: p.compound?.province || '',
            source: 'GOONG',
          })),
          source: 'GOONG',
        };
      }
    }

    const normQ = normalizeProvinceName(q);
    const matched = FALLBACK_PLACES.filter((p) => {
      const haystack = normalizeProvinceName(
        `${p.mainText} ${p.secondaryText} ${p.addressLine} ${p.province}`,
      );
      return haystack.includes(normQ);
    });

    const list = matched.length > 0 ? matched : FALLBACK_PLACES.slice(0, 5);
    return {
      predictions: list.map((p) => ({
        placeId: p.placeId,
        description: p.addressLine,
        mainText: p.mainText,
        secondaryText: p.secondaryText,
        province: p.province,
        source: 'FALLBACK',
      })),
      source: 'FALLBACK',
    };
  }

  async geocodePlace(params: {
    placeId?: string;
    lat?: number;
    lng?: number;
  }): Promise<GeocodeResultDto> {
    const placeId = (params.placeId ?? '').trim();
    const hasCoords =
      typeof params.lat === 'number' &&
      !Number.isNaN(params.lat) &&
      typeof params.lng === 'number' &&
      !Number.isNaN(params.lng);

    if (!placeId && !hasCoords) {
      throw new BadRequestException(
        'Cần cung cấp placeId hoặc cặp tọa độ lat & lng.',
      );
    }

    const apiKey = this.getGoongApiKey();

    if (apiKey && placeId && !placeId.startsWith('fallback-')) {
      const url = `https://rsapi.goong.io/Place/Detail?api_key=${encodeURIComponent(
        apiKey,
      )}&place_id=${encodeURIComponent(placeId)}`;
      const data = await this.fetchJson<{
        result?: {
          place_id?: string;
          formatted_address?: string;
          compound?: { province?: string; district?: string; commune?: string };
          geometry?: { location?: { lat?: number; lng?: number } };
        };
      }>(url);

      const result = data?.result;
      if (
        result?.geometry?.location?.lat !== undefined &&
        result?.geometry?.location?.lng !== undefined
      ) {
        return {
          placeId: result.place_id || placeId,
          addressLine: result.formatted_address || '',
          province: result.compound?.province || 'Đà Nẵng',
          district: result.compound?.district || '',
          ward: result.compound?.commune || '',
          lat: result.geometry.location.lat,
          lng: result.geometry.location.lng,
          source: 'GOONG',
        };
      }
    }

    if (apiKey && hasCoords) {
      const url = `https://rsapi.goong.io/Geocode?api_key=${encodeURIComponent(
        apiKey,
      )}&latlng=${params.lat},${params.lng}`;
      const data = await this.fetchJson<{
        results?: Array<{
          place_id?: string;
          formatted_address?: string;
          compound?: { province?: string; district?: string; commune?: string };
        }>;
      }>(url);

      const first = data?.results?.[0];
      if (first) {
        return {
          placeId: first.place_id || `gps-${params.lat}-${params.lng}`,
          addressLine: first.formatted_address || '',
          province: first.compound?.province || 'Đà Nẵng',
          district: first.compound?.district || '',
          ward: first.compound?.commune || '',
          lat: params.lat!,
          lng: params.lng!,
          source: 'GOONG',
        };
      }
    }

    if (placeId) {
      const found = FALLBACK_PLACES.find((p) => p.placeId === placeId);
      if (found) {
        return {
          placeId: found.placeId,
          addressLine: found.addressLine,
          province: found.province,
          district: found.district,
          ward: found.ward,
          lat: found.lat,
          lng: found.lng,
          source: 'FALLBACK',
        };
      }
    }

    if (hasCoords) {
      let nearest = FALLBACK_PLACES[0];
      let minDist = Number.POSITIVE_INFINITY;
      for (const p of FALLBACK_PLACES) {
        const d = haversineKm(params.lat!, params.lng!, p.lat, p.lng);
        if (d < minDist) {
          minDist = d;
          nearest = p;
        }
      }
      return {
        placeId: `fallback-gps-${nearest.placeId}`,
        addressLine: nearest.addressLine,
        province: nearest.province,
        district: nearest.district,
        ward: nearest.ward,
        lat: params.lat!,
        lng: params.lng!,
        source: 'FALLBACK',
      };
    }

    const fallback = FALLBACK_PLACES[0];
    return {
      placeId: fallback.placeId,
      addressLine: fallback.addressLine,
      province: fallback.province,
      district: fallback.district,
      ward: fallback.ward,
      lat: fallback.lat,
      lng: fallback.lng,
      source: 'FALLBACK',
    };
  }

  private async lookupShopOrigin(shopId: string): Promise<{
    shopName: string;
    addressLine: string;
    province: string;
    lat: number;
    lng: number;
  }> {
    let shopName = 'Gian hàng';
    let pickup: AddressDto | null = null;

    if (this.shopModel) {
      const doc = await this.shopModel.findById(shopId).lean();
      if (doc) {
        shopName = doc.name;
        pickup = (doc.pickupAddress as AddressDto | null) ?? null;
      }
    } else {
      const mem = IN_MEMORY_SHOPS.find((s) => s.id === shopId);
      if (mem) {
        shopName = mem.name;
        pickup = mem.pickupAddress ?? null;
      }
    }

    if (pickup && pickup.province) {
      const fallbackCoords = this.resolveFallbackCoordsForProvince(pickup.province);
      const addressLine = [
        pickup.streetAddress,
        pickup.ward,
        pickup.district,
        pickup.province,
      ]
        .filter(Boolean)
        .join(', ');

      return {
        shopName,
        addressLine: addressLine || fallbackCoords.addressLine,
        province: pickup.province,
        lat: typeof pickup.lat === 'number' ? pickup.lat : fallbackCoords.lat,
        lng: typeof pickup.lng === 'number' ? pickup.lng : fallbackCoords.lng,
      };
    }

    return {
      shopName,
      ...DEFAULT_ORIGIN,
    };
  }

  private async getLocalRoadGeometry(
    origin: [number, number],
    destination: [number, number],
  ): Promise<RoadGeometry | null> {
    const baseUrl = process.env.GRAPHHOPPER_URL?.trim();
    if (!baseUrl) return null;

    let url: URL;
    try {
      url = new URL('route', baseUrl.replace(/\/?$/, '/'));
    } catch {
      return null;
    }
    url.searchParams.append('point', origin.join(','));
    url.searchParams.append('point', destination.join(','));
    url.searchParams.set('profile', 'motorcycle');
    url.searchParams.set('instructions', 'false');
    url.searchParams.set('points_encoded', 'false');

    const data = await this.fetchJson<{
      paths?: Array<{ distance?: number; points?: { coordinates?: number[][] } }>;
    }>(url.toString(), 3000);
    const path = data?.paths?.[0];
    const points = path?.points?.coordinates;
    if (!Array.isArray(points) || points.length < 2 || !points.every(
      (point) => Array.isArray(point) && Number.isFinite(point[0]) && Number.isFinite(point[1]),
    )) return null;

    return {
      routePolyline: encodeSimplePolyline(points.map(([lng, lat]) => [lat, lng])),
      routeGeometrySource: 'GRAPHHOPPER',
      routeDistanceKm: typeof path?.distance === 'number' && Number.isFinite(path.distance) && path.distance >= 0
        ? Number((path.distance / 1000).toFixed(2))
        : undefined,
    };
  }

  private async computeMotorbikeRoute(
    originLat: number,
    originLng: number,
    destLat: number,
    destLng: number,
  ): Promise<{
    distanceKm: number;
    durationMinutes: number;
    routeSource: 'GOONG' | 'FALLBACK';
    routePolyline: string;
    routeGeometrySource: 'GOONG' | 'GRAPHHOPPER' | 'ESTIMATE';
    routeDistanceKm?: number;
  }> {
    const apiKey = this.getGoongApiKey();
    let geometry: RoadGeometry | null = null;
    let goongEstimate: { distanceKm: number; durationMinutes: number } | undefined;

    if (apiKey) {
      const dmUrl = `https://rsapi.goong.io/DistanceMatrix?origins=${originLat},${originLng}&destinations=${destLat},${destLng}&vehicle=bike&api_key=${encodeURIComponent(
        apiKey,
      )}`;
      const dirUrl = `https://rsapi.goong.io/Direction?origin=${originLat},${originLng}&destination=${destLat},${destLng}&vehicle=bike&api_key=${encodeURIComponent(
        apiKey,
      )}`;

      const [dmData, dirData] = await Promise.all([
        this.fetchJson<{
          rows?: Array<{
            elements?: Array<{
              distance?: { value?: number };
              duration?: { value?: number };
            }>;
          }>;
        }>(dmUrl),
        this.fetchJson<{
          routes?: Array<{
            overview_polyline?: { points?: string };
            legs?: Array<{ distance?: { value?: number } }>;
          }>;
        }>(dirUrl),
      ]);

      const element = dmData?.rows?.[0]?.elements?.[0];
      if (typeof element?.distance?.value === 'number' && Number.isFinite(element.distance.value)) {
        const distanceKm = Number((element.distance.value / 1000).toFixed(2));
        const durationMinutes = Math.max(
          5,
          Math.round((element.duration?.value ?? distanceKm * 150) / 60),
        );
        goongEstimate = { distanceKm, durationMinutes };
      }

      const route = dirData?.routes?.[0];
      const polyline = route?.overview_polyline?.points?.trim();
      if (polyline) {
        const distance = route?.legs?.[0]?.distance?.value;
        geometry = {
          routePolyline: polyline,
          routeGeometrySource: 'GOONG',
          routeDistanceKm: typeof distance === 'number' && Number.isFinite(distance) && distance >= 0
            ? Number((distance / 1000).toFixed(2))
            : goongEstimate?.distanceKm,
        };
      }
    }

    geometry ??= await this.getLocalRoadGeometry([originLat, originLng], [destLat, destLng]);

    // Keep the existing shipping quote and express eligibility calculation separate from map geometry.
    const straightKm = haversineKm(originLat, originLng, destLat, destLng);
    const roadKm = Number((straightKm * 1.25).toFixed(2));
    const durationMinutes = Math.max(10, Math.round((roadKm / 25) * 60) + 5);
    return {
      ...(goongEstimate ?? { distanceKm: roadKm, durationMinutes }),
      routeSource: goongEstimate ? 'GOONG' : 'FALLBACK',
      ...(geometry ?? {
        routePolyline: encodeSimplePolyline([
          [originLat, originLng],
          [(originLat + destLat) / 2, (originLng + destLng) / 2],
          [destLat, destLng],
        ]),
        routeGeometrySource: 'ESTIMATE',
      }),
    };
  }

  async quoteShipping(
    dto: ShippingQuoteRequestDto,
  ): Promise<ShippingQuoteResponseDto> {
    const province = (dto?.destinationAddress?.province ?? '').trim();
    if (!province) {
      throw new BadRequestException(
        'Thiếu tỉnh/thành phố nhận hàng (destinationAddress.province).',
      );
    }
    if (!Array.isArray(dto.shopItems) || dto.shopItems.length === 0) {
      throw new BadRequestException(
        'Danh sách shopItems cần báo giá không được để trống.',
      );
    }

    const fallbackDest = this.resolveFallbackCoordsForProvince(province);
    const destLat =
      typeof dto.destinationAddress.lat === 'number'
        ? dto.destinationAddress.lat
        : fallbackDest.lat;
    const destLng =
      typeof dto.destinationAddress.lng === 'number'
        ? dto.destinationAddress.lng
        : fallbackDest.lng;
    const destAddressLine =
      (dto.destinationAddress.addressLine ?? '').trim() ||
      fallbackDest.addressLine;

    const quotes: ShopShippingQuoteDto[] = [];

    for (const item of dto.shopItems) {
      const shopId = (item.shopId ?? '').trim();
      const actualWeightGrams = Math.max(1, Math.ceil(Number(item.totalWeightGrams) || 200));
      if (!shopId) {
        throw new BadRequestException('Thiếu shopId trong shopItems.');
      }

      const origin = await this.lookupShopOrigin(shopId);
      const shippingZone = resolveShippingZone(origin.province, province);
      const billableWeightGrams = computeBillableWeightGrams(
        actualWeightGrams,
        item.dimensionsCm,
      );
      const standardFee = calculateStandardShippingFee(
        shippingZone,
        billableWeightGrams,
      );

      const route = await this.computeMotorbikeRoute(
        origin.lat,
        origin.lng,
        destLat,
        destLng,
      );

      const isSameProvince = shippingZone === 'SAME_PROVINCE';
      const withinMaxKm =
        route.distanceKm <= SHOPEE_EXPRESS_2H_CONFIG.maxDistanceKm;
      const expressEligible = isSameProvince && withinMaxKm;

      let ineligibleReason: string | null = null;
      if (!isSameProvince) {
        ineligibleReason =
          'Giao Hỏa tốc 2 Giờ chỉ áp dụng khi kho shop và địa chỉ nhận cùng tỉnh/thành phố.';
      } else if (!withinMaxKm) {
        ineligibleReason = `Khoảng cách giao hàng (${route.distanceKm} km) vượt quá giới hạn tối đa ${SHOPEE_EXPRESS_2H_CONFIG.maxDistanceKm} km của kênh Hỏa tốc 2 Giờ.`;
      }

      const estimatedDays =
        shippingZone === 'SAME_PROVINCE'
          ? '1–2 ngày'
          : shippingZone === 'SAME_REGION'
            ? '2–3 ngày'
            : '3–5 ngày';

      quotes.push({
        shopId,
        shopName: origin.shopName,
        pickupAddress: {
          addressLine: origin.addressLine,
          province: origin.province,
          lat: origin.lat,
          lng: origin.lng,
        },
        shippingZone,
        actualWeightGrams,
        billableWeightGrams,
        distanceKm: route.distanceKm,
        durationMinutes: route.durationMinutes,
        routePolyline: route.routePolyline,
        routeSource: route.routeSource,
        routeGeometrySource: route.routeGeometrySource,
        routeDistanceKm: route.routeDistanceKm,
        channels: {
          STANDARD: {
            channel: 'STANDARD',
            label: 'SPX Express (Tiêu chuẩn toàn quốc)',
            eligible: true,
            fee: standardFee,
            estimatedDays,
          },
          EXPRESS_2H: {
            channel: 'EXPRESS_2H',
            label: 'SPX Instant (Hỏa tốc 2 Giờ)',
            eligible: expressEligible,
            fee: expressEligible
              ? calculateExpress2hShippingFee(route.distanceKm)
              : null,
            estimatedMinutes: expressEligible ? route.durationMinutes : null,
            ineligibleReason,
          },
        },
      });
    }

    return {
      destinationAddress: {
        province,
        addressLine: destAddressLine,
        lat: destLat,
        lng: destLng,
      },
      quotes,
    };
  }
}
