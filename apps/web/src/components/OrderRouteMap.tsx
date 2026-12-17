import { useMemo } from 'react';
import CheckoutRouteMap from './CheckoutRouteMap';
import { decodeEncodedPolyline, type BuyerOrderDto } from '../services/orderApi';
import '../styles/checkout-route-map.css';

export function OrderRouteMap({ order }: { order: BuyerOrderDto }) {
  const pickup = order.pickupAddress;
  const delivery = order.shippingAddress;
  const quotes = useMemo(() => {
    if (pickup.lat == null || pickup.lng == null) return [];
    const points = decodeEncodedPolyline(order.routePolyline);
    const [first, middle, last] = points;
    const isLegacyEstimate = points.length === 3 &&
      Math.abs((first[0] + last[0]) / 2 - middle[0]) <= .00001 &&
      Math.abs((first[1] + last[1]) / 2 - middle[1]) <= .00001;

    return [{
      shopId: order.shopId,
      shopName: order.shopName,
      pickupAddress: { ...pickup, lat: pickup.lat, lng: pickup.lng },
      distanceKm: order.distanceKm,
      routePolyline: order.routePolyline,
      routeGeometrySource: isLegacyEstimate ? 'ESTIMATE' as const : undefined,
    }];
  }, [order, pickup]);

  if (quotes.length === 0 || delivery.lat == null || delivery.lng == null) return null;
  return <CheckoutRouteMap quotes={quotes} destination={{ lat: delivery.lat, lng: delivery.lng, province: delivery.province }} />;
}
