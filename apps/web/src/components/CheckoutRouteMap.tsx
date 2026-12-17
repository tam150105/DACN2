import { useEffect, useMemo, useRef, useState } from 'react';
import { Compass, HouseLine, MapTrifold, Minus, Plus, Storefront } from '@phosphor-icons/react';
import { LngLatBounds, Map as MapLibreMap, Marker, Popup, setWorkerUrl, type GeoJSONSource, type LngLatLike } from 'maplibre-gl';
import mapWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { FeatureCollection, LineString } from 'geojson';
import { decodeEncodedPolyline, type ShopShippingQuoteDto } from '../services/orderApi';
import 'maplibre-gl/dist/maplibre-gl.css';

setWorkerUrl(mapWorkerUrl);

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/positron';
const ROUTE_SOURCE = 'checkout-routes';
const ROUTE_COLOR = '#8a2757';

type RouteMapQuote = Pick<ShopShippingQuoteDto, 'shopId' | 'shopName' | 'pickupAddress' |
  'distanceKm' | 'routeDistanceKm' | 'routePolyline' | 'routeGeometrySource'> &
  Partial<Pick<ShopShippingQuoteDto, 'routeSource'>>;

interface CheckoutRouteMapProps {
  quotes: RouteMapQuote[];
  destination: { lat: number; lng: number; province: string };
}

function addLocation(map: MapLibreMap, point: LngLatLike, caption: string, kind: 'delivery' | 'warehouse') {
  const marker = document.createElement('button');
  marker.type = 'button';
  marker.className = 'checkout-route-marker is-' + kind;
  marker.setAttribute('aria-label', caption);
  marker.textContent = kind === 'delivery' ? '●' : '■';

  return new Marker({ element: marker })
    .setLngLat(point)
    .setPopup(new Popup({ offset: 16, closeButton: false }).setText(caption))
    .addTo(map);
}

function fitRoute(map: MapLibreMap, bounds: LngLatBounds) {
  const padding = map.getContainer().clientWidth < 480 ? 43 : 56;
  map.fitBounds(bounds, { padding, maxZoom: 14, duration: 0 });
}

export default function CheckoutRouteMap({ quotes, destination }: CheckoutRouteMapProps) {
  const stage = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const boundsRef = useRef<LngLatBounds | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const { lat, lng, province } = destination;
  const routes = useMemo(() => quotes.map((quote) => {
    const origin: [number, number] = [quote.pickupAddress.lng, quote.pickupAddress.lat];
    const points = decodeEncodedPolyline(quote.routePolyline);
    const estimated = quote.routeGeometrySource
      ? quote.routeGeometrySource === 'ESTIMATE' || points.length < 2
      : quote.routeSource === 'FALLBACK' || points.length <= 2;
    const coordinates: Array<[number, number]> = estimated
      ? [origin, [lng, lat]]
      : points.map(([latitude, longitude]) => [longitude, latitude]);
    return { quote, origin, coordinates, estimated };
  }), [quotes, lat, lng]);

  useEffect(() => {
    if (!stage.current) return;
    setStatus('loading');
    let map: MapLibreMap;
    try {
      map = new MapLibreMap({
        container: stage.current,
        style: MAP_STYLE,
        center: [lng, lat],
        zoom: 12,
        maxZoom: 19,
        minZoom: 3,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        scrollZoom: false,
        attributionControl: false,
      });
    } catch {
      setStatus('unavailable');
      return;
    }

    mapRef.current = map;
    map.getCanvas().setAttribute('aria-label', 'Bản đồ tuyến giao hàng');
    const observer = new ResizeObserver(() => map.resize());
    observer.observe(stage.current);
    const timeout = window.setTimeout(() => setStatus('unavailable'), 9000);
    map.once('load', () => {
      window.clearTimeout(timeout);
      map.touchZoomRotate.disableRotation();
      if (map.getLayer('water')?.type === 'fill') map.setPaintProperty('water', 'fill-color', '#dcebef');
      setStatus('ready');
    });
    map.on('webglcontextlost', () => setStatus('unavailable'));

    return () => {
      window.clearTimeout(timeout);
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      boundsRef.current = null;
    };
  }, [lat, lng]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || status !== 'ready') return;

    const delivery: [number, number] = [lng, lat];
    const bounds = new LngLatBounds(delivery, delivery);
    const origins = new Map<string, { origin: [number, number]; shops: string[] }>();
    const features: FeatureCollection<LineString> = { type: 'FeatureCollection', features: [] };
    for (const { quote, origin, coordinates, estimated } of routes) {
      bounds.extend(origin);
      coordinates.forEach((coordinate) => bounds.extend(coordinate));
      features.features.push({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates },
        properties: { estimated },
      });

      const key = origin.join(',');
      const previous = origins.get(key);
      if (previous) previous.shops.push(quote.shopName);
      else origins.set(key, { origin, shops: [quote.shopName] });
    }

    const existingSource = map.getSource<GeoJSONSource>(ROUTE_SOURCE);
    if (existingSource) {
      existingSource.setData(features);
    } else {
      map.addSource(ROUTE_SOURCE, { type: 'geojson', data: features });
      map.addLayer({
        id: 'checkout-route-border', source: ROUTE_SOURCE, type: 'line',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#fff', 'line-width': 7 },
      });
      map.addLayer({
        id: 'checkout-route-road', source: ROUTE_SOURCE, type: 'line',
        filter: ['==', ['get', 'estimated'], false],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': ROUTE_COLOR, 'line-width': 3.5 },
      });
      map.addLayer({
        id: 'checkout-route-estimate', source: ROUTE_SOURCE, type: 'line',
        filter: ['==', ['get', 'estimated'], true],
        paint: { 'line-color': ROUTE_COLOR, 'line-width': 3, 'line-dasharray': [2, 2] },
      });
    }

    const warehouseMarkers = Array.from(origins.values(), ({ origin, shops }) =>
      addLocation(map, origin, shops.join(', '), 'warehouse'),
    );
    const deliveryMarker = addLocation(map, delivery, province ? 'Điểm giao · ' + province : 'Điểm giao', 'delivery');
    boundsRef.current = bounds;
    fitRoute(map, bounds);

    return () => {
      warehouseMarkers.forEach((marker) => marker.remove());
      deliveryMarker.remove();
    };
  }, [routes, status, lat, lng, province]);

  function viewWarehouse(origin: [number, number], coordinates: Array<[number, number]>) {
    const map = mapRef.current;
    if (!map) return;
    const bounds = new LngLatBounds([lng, lat], [lng, lat]).extend(origin);
    coordinates.forEach((coordinate) => bounds.extend(coordinate));
    fitRoute(map, bounds);
    map.getCanvas().focus({ preventScroll: true });
    map.getContainer().scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }

  return (
    <div className="checkout-route">
      <div className="checkout-route-viewport">
        <div ref={stage} className="checkout-route-stage" hidden={status === 'unavailable'} />
        {status !== 'ready' && (
          <div className="checkout-route-placeholder" role="status">
            <MapTrifold size={25} aria-hidden="true" />
            <span>{status === 'loading' ? 'Đang tải bản đồ…' : 'Bản đồ tạm thời chưa tải được'}</span>
          </div>
        )}
        {status === 'ready' && (
          <div className="checkout-route-controls" role="group" aria-label="Điều khiển bản đồ">
            <button type="button" aria-label="Phóng to" title="Phóng to" onClick={() => mapRef.current?.zoomIn()}><Plus size={17} aria-hidden="true" /></button>
            <button type="button" aria-label="Thu nhỏ" title="Thu nhỏ" onClick={() => mapRef.current?.zoomOut()}><Minus size={17} aria-hidden="true" /></button>
            <button type="button" aria-label="Xem toàn tuyến" title="Xem toàn tuyến" onClick={() => {
              if (mapRef.current && boundsRef.current) fitRoute(mapRef.current, boundsRef.current);
            }}><Compass size={18} aria-hidden="true" /></button>
          </div>
        )}
      </div>

      {status === 'ready' && (
        <p className="checkout-route-attribution">
          <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">OpenFreeMap</a>
          {' · © '}<a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">OpenMapTiles</a>
          {' · © '}<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>
        </p>
      )}

      <div className="checkout-route-stops">
        <div className="checkout-route-destination">
          <span className="checkout-route-stop-icon is-delivery"><HouseLine size={17} aria-hidden="true" /></span>
          <div><span>Điểm giao</span><strong>{province || 'Địa chỉ đã chọn'}</strong></div>
        </div>
        <ul aria-label="Kho gửi hàng">
          {routes.map(({ quote, origin, coordinates }) => {
            const warehouse = <>
              <span className="checkout-route-stop-icon"><Storefront size={17} aria-hidden="true" /></span>
              <span className="checkout-route-warehouse"><strong>{quote.shopName}</strong><span>Kho {quote.pickupAddress.province}</span></span>
              <span className="checkout-route-distance">{(quote.routeDistanceKm ?? quote.distanceKm).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} km</span>
            </>;
            return (
              <li key={quote.shopId}>
                {status === 'ready' ? (
                  <button type="button" className="checkout-route-warehouse-row" onClick={() => viewWarehouse(origin, coordinates)}
                    aria-label={'Xem tuyến từ ' + quote.shopName} title="Xem tuyến trên bản đồ">
                    {warehouse}
                  </button>
                ) : (
                  <div className="checkout-route-warehouse-row">{warehouse}</div>
                )}
              </li>
            );
          })}
        </ul>
        {routes.some(({ estimated }) => estimated) && (
          <p className="checkout-route-note"><span aria-hidden="true" /> Nét đứt biểu thị tuyến ước tính.</p>
        )}
      </div>
    </div>
  );
}
