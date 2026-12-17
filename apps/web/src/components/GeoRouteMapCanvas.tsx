import { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  ArrowSquareOut,
  Compass,
  GlobeHemisphereEast,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  MapTrifold,
  Stack,
} from '@phosphor-icons/react';
import { ShippingChannel } from '../services/orderApi';

export interface MapRouteSegment {
  id: string;
  shopName: string;
  shopProvince: string;
  pickupLat: number;
  pickupLng: number;
  polylinePoints: Array<[number, number]>;
  distanceKm: number;
  durationMinutes: number;
  channel: ShippingChannel;
}

export interface GeoRouteMapCanvasProps {
  routes: MapRouteSegment[];
  destination: {
    label: string;
    subLabel?: string;
    lat: number;
    lng: number;
  };
  isShippingActive?: boolean;
  height?: number;
  googleMapsUrl?: string;
  hudContent?: ReactNode;
}

type TileStyleKey = 'modern' | 'osm' | 'satellite';

const TILE_PROVIDERS: Record<
  TileStyleKey,
  { label: string; url: string; attribution: string; className: string }
> = {
  modern: {
    label: 'Bản đồ Phố',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    className: 'dacn2-tiles-modern',
  },
  osm: {
    label: 'OSM Gốc',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    className: '',
  },
  satellite: {
    label: 'Vệ tinh',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri World Imagery',
    className: '',
  },
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function createPinIcon(
  variant: 'shop' | 'buyer' | 'courier',
  badgeText: string,
): L.DivIcon {
  const safeBadge = escapeHtml(badgeText);
  const iconSvg =
    variant === 'shop'
      ? '<svg width="14" height="14" viewBox="0 0 256 256" fill="currentColor"><path d="M232,96a7.89,7.89,0,0,0-.3-2.2L217.35,43.6A16.07,16.07,0,0,0,202,32H54A16.07,16.07,0,0,0,38.65,43.6L24.31,93.8A7.89,7.89,0,0,0,24,96h0v16a40,40,0,0,0,16,32v64a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V144a40,40,0,0,0,16-32V96ZM54,48H202l11.42,40H42.61Z"/></svg>'
      : variant === 'courier'
        ? '<svg width="14" height="14" viewBox="0 0 256 256" fill="currentColor"><path d="M216,120a40.1,40.1,0,0,0-13.21,2.24L185.07,85A24.13,24.13,0,0,0,163.39,72H144a8,8,0,0,0,0,16h19.39a8,8,0,0,1,7.23,4.55l6.87,14.45H136V96a8,8,0,0,0-8-8H56a8,8,0,0,0-8,8v24.47A40,40,0,1,0,87.2,168h42.42a16,16,0,0,0,14.31-8.85L162.88,121l15.49,32.51A40,40,0,1,0,216,120Z"/></svg>'
        : '<svg width="14" height="14" viewBox="0 0 256 256" fill="currentColor"><path d="M219.31,108.68l-80-80a16,16,0,0,0-22.62,0l-80,80A15.87,15.87,0,0,0,32,120v96a8,8,0,0,0,8,8h64a8,8,0,0,0,8-8V160h32v56a8,8,0,0,0,8,8h64a8,8,0,0,0,8-8V120A15.87,15.87,0,0,0,219.31,108.68Z"/></svg>';

  return L.divIcon({
    className: 'dacn2-map-pin-wrapper',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    html: `
      <div class="dacn2-map-pin is-${variant}">
        <span class="dacn2-pin-pulse"></span>
        <span class="dacn2-pin-core">${iconSvg}</span>
        <span class="dacn2-pin-label">${safeBadge}</span>
      </div>
    `,
  });
}

export function GeoRouteMapCanvas({
  routes,
  destination,
  isShippingActive = false,
  height = 290,
  googleMapsUrl,
  hudContent,
}: GeoRouteMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const boundsRef = useRef<L.LatLngBounds | null>(null);

  const [tileStyle, setTileStyle] = useState<TileStyleKey>('modern');
  const [tileOffline, setTileOffline] = useState(false);

  const signature = useMemo(() => {
    return JSON.stringify({
      dest: [destination.lat, destination.lng, destination.label],
      shipping: isShippingActive,
      routes: routes.map((r) => [
        r.id,
        r.pickupLat,
        r.pickupLng,
        r.channel,
        r.polylinePoints.length,
        r.polylinePoints[0],
        r.polylinePoints[r.polylinePoints.length - 1],
      ]),
    });
  }, [routes, destination, isShippingActive]);

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [destination.lat, destination.lng],
      zoom: 13,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      zoomControl: false,
      attributionControl: false,
    });

    const overlayGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    overlayGroupRef.current = overlayGroup;

    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      overlayGroupRef.current = null;
    };
  }, []);

  // Swap tile layer cleanly when tileStyle switches
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
      tileLayerRef.current = null;
    }

    setTileOffline(false);
    const provider = TILE_PROVIDERS[tileStyle];
    const layer = L.tileLayer(provider.url, {
      maxZoom: 19,
      crossOrigin: true,
      className: provider.className,
    });

    let errCount = 0;
    layer.on('tileerror', () => {
      errCount += 1;
      if (errCount >= 4) {
        setTileOffline(true);
      }
    });
    layer.on('tileload', () => {
      setTileOffline(false);
    });

    layer.addTo(map);
    tileLayerRef.current = layer;
  }, [tileStyle]);

  // Draw markers and decoded Goong route polylines
  useEffect(() => {
    const map = mapRef.current;
    const overlay = overlayGroupRef.current;
    if (!map || !overlay) return;

    overlay.clearLayers();
    const bounds = L.latLngBounds([[destination.lat, destination.lng]]);

    // Draw each route segment and shop pickup pin
    for (const seg of routes) {
      const pts: Array<[number, number]> =
        seg.polylinePoints.length >= 2
          ? seg.polylinePoints
          : [
              [seg.pickupLat, seg.pickupLng],
              [destination.lat, destination.lng],
            ];

      for (const pt of pts) {
        bounds.extend(pt);
      }
      bounds.extend([seg.pickupLat, seg.pickupLng]);

      const mainColor = seg.channel === 'EXPRESS_2H' ? '#e11d48' : '#2563eb';
      const glowColor =
        seg.channel === 'EXPRESS_2H'
          ? 'rgba(225, 29, 72, 0.24)'
          : 'rgba(37, 99, 235, 0.22)';

      // Outer luminous route trace
      L.polyline(pts, {
        color: glowColor,
        weight: 10,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(overlay);

      // Solid primary route line
      L.polyline(pts, {
        color: mainColor,
        weight: 4.5,
        opacity: 0.95,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(overlay);

      // Crisp dashed centerline showing direction feel
      L.polyline(pts, {
        color: '#ffffff',
        weight: 1.5,
        dashArray: '6 8',
        opacity: 0.85,
      }).addTo(overlay);

      // Shop Origin Pin
      const shopMarker = L.marker([seg.pickupLat, seg.pickupLng], {
        icon: createPinIcon('shop', `Kho ${seg.shopProvince}`),
      }).addTo(overlay);
      shopMarker.bindPopup(
        `<strong>${escapeHtml(seg.shopName)}</strong><br/>Kho xuất hàng: ${escapeHtml(
          seg.shopProvince,
        )}<br/>Quãng đường: <b>${seg.distanceKm} km</b> (~${seg.durationMinutes} phút)`,
      );

      // Active Courier pulse marker on route midpoint if order is currently SHIPPING
      if (isShippingActive && pts.length >= 2) {
        const midPt = pts[Math.floor((pts.length - 1) / 2)];
        const courierMarker = L.marker(midPt, {
          icon: createPinIcon('courier', `Shipper · ~${seg.durationMinutes}p`),
          zIndexOffset: 250,
        }).addTo(overlay);
        courierMarker.bindPopup(
          `<strong>Đang trên đường giao</strong><br/>Dự kiến còn ~${seg.durationMinutes} phút (${seg.distanceKm} km)`,
        );
      }
    }

    // Destination Buyer Home Pin
    const buyerMarker = L.marker([destination.lat, destination.lng], {
      icon: createPinIcon('buyer', destination.label),
      zIndexOffset: 300,
    }).addTo(overlay);
    if (destination.subLabel) {
      buyerMarker.bindPopup(
        `<strong>${escapeHtml(destination.label)}</strong><br/>${escapeHtml(
          destination.subLabel,
        )}`,
      );
    }

    boundsRef.current = bounds;
    if (bounds.isValid()) {
      map.fitBounds(bounds, {
        paddingTopLeft: [28, 72],
        paddingBottomRight: [28, 54],
        maxZoom: routes.length > 0 ? 15 : 14,
        animate: true,
      });
    }
  }, [signature, routes, destination, isShippingActive]);

  function handleFitBounds() {
    const map = mapRef.current;
    const bounds = boundsRef.current;
    if (map && bounds && bounds.isValid()) {
      map.fitBounds(bounds, {
        paddingTopLeft: [28, 72],
        paddingBottomRight: [28, 54],
        maxZoom: 15,
        animate: true,
      });
    }
  }

  return (
    <div className="geo-map-shell" style={{ height }}>
      {/* Live Leaflet Interactive Map Stage */}
      <div ref={containerRef} className="geo-leaflet-stage" />

      {/* Fallback indicator if running completely without internet */}
      {tileOffline && (
        <div className="geo-offline-pill">
          <GlobeHemisphereEast size={13} weight="fill" aria-hidden="true" />
          <span>Mất kết nối tile — đang hiển thị tọa độ lộ trình</span>
        </div>
      )}

      {/* Top-Left Floating Glassmorphism HUD */}
      {hudContent && <div className="geo-hud-topleft">{hudContent}</div>}

      {/* Top-Right Floating Map Style Switcher */}
      <div className="geo-hud-topright">
        <div className="geo-style-pills" role="group" aria-label="Kiểu bản đồ">
          {(Object.keys(TILE_PROVIDERS) as TileStyleKey[]).map((key) => (
            <button
              key={key}
              type="button"
              className={`geo-style-btn ${tileStyle === key ? 'is-active' : ''}`}
              onClick={() => setTileStyle(key)}
            >
              {key === 'satellite' ? (
                <Stack size={12} weight="bold" aria-hidden="true" />
              ) : (
                <MapTrifold size={12} weight="bold" aria-hidden="true" />
              )}
              <span>{TILE_PROVIDERS[key].label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Bottom-Right Floating Zoom, Fit & Maps Controls */}
      <div className="geo-hud-bottomright">
        <div className="geo-zoom-pill">
          <button
            type="button"
            className="geo-ctrl-btn"
            onClick={() => mapRef.current?.zoomIn()}
            aria-label="Phóng to bản đồ"
          >
            <MagnifyingGlassPlus size={14} weight="bold" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="geo-ctrl-btn"
            onClick={() => mapRef.current?.zoomOut()}
            aria-label="Thu nhỏ bản đồ"
          >
            <MagnifyingGlassMinus size={14} weight="bold" aria-hidden="true" />
          </button>
          <button
            type="button"
            className="geo-ctrl-btn"
            onClick={handleFitBounds}
            aria-label="Căn giữa toàn tuyến"
            title="Căn giữa toàn tuyến"
          >
            <Compass size={14} weight="bold" aria-hidden="true" />
          </button>
          {googleMapsUrl && (
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noreferrer"
              className="geo-ext-btn"
              title="Mở chỉ đường trên Google Maps"
            >
              <span>Maps</span>
              <ArrowSquareOut size={12} weight="bold" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
