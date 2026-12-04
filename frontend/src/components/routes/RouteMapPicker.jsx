import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

function createPinIcon(bgColor, textColor, label, ringColor) {
  return L.divIcon({
    className: 'custom-route-pin',
    html: `<div style="
      width: 28px;
      height: 28px;
      border-radius: 9999px;
      background: ${bgColor};
      color: ${textColor};
      border: 2.5px solid #ffffff;
      box-shadow: 0 2px 8px rgba(0,0,0,0.35), 0 0 0 2px ${ringColor};
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 800;
      font-size: 11px;
      font-family: Inter, system-ui, sans-serif;
    ">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

export default function RouteMapPicker({
  origin,
  destination,
  stops = [],
  routeGeometry = [],
  pickingTarget = null,
  onMapPick,
  onCancelPick,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const pickCallbackRef = useRef(onMapPick);
  const pickingTargetRef = useRef(pickingTarget);

  useEffect(() => {
    pickCallbackRef.current = onMapPick;
  }, [onMapPick]);

  useEffect(() => {
    pickingTargetRef.current = pickingTarget;
    if (containerRef.current) {
      containerRef.current.style.cursor = pickingTarget ? 'crosshair' : '';
    }
  }, [pickingTarget]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [33.749, -84.388],
      zoom: 10,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const layers = L.layerGroup().addTo(map);

    map.on('click', (e) => {
      if (pickingTargetRef.current && pickCallbackRef.current) {
        pickCallbackRef.current(e.latlng.lat, e.latlng.lng);
      }
    });

    mapRef.current = map;
    layerGroupRef.current = layers;

    // Ensure tiles render properly after modal transition
    const timer = setTimeout(() => map.invalidateSize(), 180);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layers = layerGroupRef.current;
    if (!map || !layers) return;

    layers.clearLayers();
    const boundsPoints = [];

    if (routeGeometry && routeGeometry.length >= 2) {
      L.polyline(routeGeometry, {
        color: '#351C15',
        weight: 6,
        opacity: 0.35,
      }).addTo(layers);

      L.polyline(routeGeometry, {
        color: '#2563EB',
        weight: 4,
        opacity: 0.9,
      }).addTo(layers);
    }

    if (origin && Number.isFinite(origin.lat) && Number.isFinite(origin.lng)) {
      L.marker([origin.lat, origin.lng], {
        icon: createPinIcon('#059669', '#ffffff', 'P', 'rgba(5,150,105,0.25)'),
      })
        .bindPopup(`<strong>Pickup / Origin</strong><br/>${origin.address || ''}`)
        .addTo(layers);
      boundsPoints.push([origin.lat, origin.lng]);
    }

    stops.forEach((stop, index) => {
      if (stop && Number.isFinite(stop.lat) && Number.isFinite(stop.lng)) {
        L.marker([stop.lat, stop.lng], {
          icon: createPinIcon('#FFB500', '#351C15', String(index + 1), 'rgba(255,181,0,0.35)'),
        })
          .bindPopup(`<strong>Stop #${index + 1}</strong><br/>${stop.address || ''}`)
          .addTo(layers);
        boundsPoints.push([stop.lat, stop.lng]);
      }
    });

    if (destination && Number.isFinite(destination.lat) && Number.isFinite(destination.lng)) {
      L.marker([destination.lat, destination.lng], {
        icon: createPinIcon('#E11D48', '#ffffff', 'D', 'rgba(225,29,72,0.25)'),
      })
        .bindPopup(`<strong>Destination</strong><br/>${destination.address || ''}`)
        .addTo(layers);
      boundsPoints.push([destination.lat, destination.lng]);
    }

    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 13, { animate: true });
    } else if (boundsPoints.length >= 2) {
      const allPts =
        routeGeometry && routeGeometry.length >= 2 ? routeGeometry : boundsPoints;
      map.fitBounds(allPts, { padding: [36, 36], maxZoom: 14 });
    }

    setTimeout(() => map.invalidateSize(), 100);
  }, [origin, destination, stops, routeGeometry]);

  const locatedStopsCount = stops.filter(
    (s) => s && Number.isFinite(s.lat) && Number.isFinite(s.lng)
  ).length;

  const getPickLabel = () => {
    if (!pickingTarget) return '';
    if (pickingTarget === 'origin') return 'Click anywhere on the map to pin Origin Location';
    if (pickingTarget === 'destination') return 'Click anywhere on the map to pin Destination Location';
    if (typeof pickingTarget === 'object' && pickingTarget.type === 'stop') {
      return `Click anywhere on the map to pin Stop #${pickingTarget.index + 1}`;
    }
    return '';
  };

  return (
    <div className="relative w-full h-72 sm:h-80 rounded-xl overflow-hidden border border-ups-gray-border shadow-inner bg-gray-100">
      <div ref={containerRef} className="w-full h-full z-10" />

      {/* Active Map-Pick Banner */}
      {pickingTarget && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[400] bg-ups-brown text-white px-3.5 py-1.5 rounded-full shadow-lg border border-ups-gold flex items-center gap-2 text-xs font-semibold whitespace-nowrap">
          <span className="w-2 h-2 rounded-full bg-ups-gold animate-ping" />
          <span>{getPickLabel()}</span>
          {onCancelPick && (
            <button
              type="button"
              onClick={onCancelPick}
              className="ml-1 text-[11px] text-ups-gold hover:underline font-bold"
            >
              Cancel
            </button>
          )}
        </div>
      )}

      {/* Legend Overlay */}
      <div className="absolute bottom-3 left-3 z-[400] bg-white/95 backdrop-blur-sm px-3 py-1.5 rounded-lg shadow-md border border-gray-200 flex items-center gap-3 text-[11px] font-semibold text-gray-700">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
          Pickup
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-ups-gold inline-block" />
          Stops ({locatedStopsCount})
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" />
          Destination
        </span>
      </div>
    </div>
  );
}
