const geocodeCache = new Map();

export function haversineKm(a, b) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.sqrt(h));
}

async function queryNominatim(query) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const data = await res.json();
  if (Array.isArray(data) && data.length > 0) {
    return {
      lat: parseFloat(data[0].lat),
      lng: parseFloat(data[0].lon),
      displayName: data[0].display_name,
    };
  }
  return null;
}

export async function geocodeAddress(rawQuery) {
  const trimmed = (rawQuery || '').trim();
  if (!trimmed) return null;

  const cacheKey = trimmed.toLowerCase();
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey);
  }

  let result = await queryNominatim(trimmed);

  // Fallback for hyper-local street numbers/names: try trailing city/region parts
  if (!result && trimmed.includes(',')) {
    const parts = trimmed
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    for (let start = 1; start < parts.length; start++) {
      const candidate = parts.slice(start).join(', ');
      if (candidate.length < 3) continue;
      result = await queryNominatim(candidate);
      if (result) break;
    }
  }

  if (result) {
    geocodeCache.set(cacheKey, result);
  }
  return result;
}

export async function reverseGeocode(lat, lng) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = await res.json();
      if (data?.display_name) {
        const shortParts = data.display_name.split(',').slice(0, 3).map((s) => s.trim());
        return shortParts.join(', ');
      }
    }
  } catch {
    // Fallback below
  }
  return `Pinned (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
}

function estimateFallbackRoute(points) {
  let straightKm = 0;
  for (let i = 0; i < points.length - 1; i++) {
    straightKm += haversineKm(points[i], points[i + 1]);
  }
  const roadKm = Math.max(0.5, Number((straightKm * 1.25).toFixed(1)));
  const durationHours = Math.max(0.1, Number((roadKm / 48).toFixed(1)));
  return {
    distanceKm: roadKm,
    durationHours,
    geometry: points.map((p) => [p.lat, p.lng]),
    source: 'estimated',
  };
}

export async function calculateDrivingRoute(points) {
  const valid = (points || []).filter(
    (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng)
  );
  if (valid.length < 2) return null;

  const coordParam = valid.map((p) => `${p.lng},${p.lat}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coordParam}?overview=full&geometries=geojson`;

  try {
    const res = await fetch(url);
    if (!res.ok) return estimateFallbackRoute(valid);
    const data = await res.json();
    if (data.code === 'Ok' && Array.isArray(data.routes) && data.routes.length > 0) {
      const route = data.routes[0];
      const distanceKm = Math.max(0.5, Number((route.distance / 1000).toFixed(1)));
      const durationHours = Math.max(0.1, Number((route.duration / 3600).toFixed(1)));
      const geometry = (route.geometry?.coordinates || []).map(([lng, lat]) => [lat, lng]);
      return {
        distanceKm,
        durationHours,
        geometry: geometry.length > 0 ? geometry : valid.map((p) => [p.lat, p.lng]),
        source: 'osrm',
      };
    }
  } catch {
    // Fallback to Haversine estimate if OSRM is unreachable
  }
  return estimateFallbackRoute(valid);
}

/**
 * Nearest-neighbor + 2-opt TSP keeping origin fixed first and destination fixed last.
 */
function localTspOrder(origin, stops, destination) {
  const remaining = [...stops];
  const ordered = [];
  let current = origin;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineKm(current, remaining[i]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    const chosen = remaining.splice(bestIdx, 1)[0];
    ordered.push(chosen);
    current = chosen;
  }

  // 2-opt improvement pass
  const pathDist = (arr) => {
    const seq = [origin, ...arr, destination];
    let total = 0;
    for (let i = 0; i < seq.length - 1; i++) {
      total += haversineKm(seq[i], seq[i + 1]);
    }
    return total;
  };

  let improved = true;
  let bestDist = pathDist(ordered);
  while (improved && ordered.length >= 2) {
    improved = false;
    for (let i = 0; i < ordered.length - 1; i++) {
      for (let j = i + 1; j < ordered.length; j++) {
        const candidate = [
          ...ordered.slice(0, i),
          ...ordered.slice(i, j + 1).reverse(),
          ...ordered.slice(j + 1),
        ];
        const d = pathDist(candidate);
        if (d + 0.01 < bestDist) {
          ordered.splice(0, ordered.length, ...candidate);
          bestDist = d;
          improved = true;
        }
      }
    }
  }

  return ordered;
}

export async function optimizeStopsShortestPath(origin, stops, destination) {
  const locatedStops = (stops || []).filter(
    (s) => s && Number.isFinite(s.lat) && Number.isFinite(s.lng)
  );
  const unlocatedStops = (stops || []).filter(
    (s) => !s || !Number.isFinite(s.lat) || !Number.isFinite(s.lng)
  );

  if (!origin || !destination || locatedStops.length < 2) {
    return null;
  }

  const currentRoute = await calculateDrivingRoute([origin, ...locatedStops, destination]);
  const beforeKm = currentRoute?.distanceKm || 0;

  let optimizedLocated = null;
  const allPoints = [origin, ...locatedStops, destination];
  const coordParam = allPoints.map((p) => `${p.lng},${p.lat}`).join(';');
  const tripUrl = `https://router.project-osrm.org/trip/v1/driving/${coordParam}?source=first&destination=last&roundtrip=false&overview=full&geometries=geojson`;

  try {
    const res = await fetch(tripUrl);
    if (res.ok) {
      const data = await res.json();
      if (
        data.code === 'Ok' &&
        Array.isArray(data.waypoints) &&
        data.waypoints.length === allPoints.length
      ) {
        // Pair each original input index with its assigned trip position
        const indexed = data.waypoints.map((wp, inputIdx) => ({
          inputIdx,
          tripOrder: wp.waypoint_index,
        }));
        indexed.sort((a, b) => a.tripOrder - b.tripOrder);

        const middle = indexed
          .filter((item) => item.inputIdx > 0 && item.inputIdx < allPoints.length - 1)
          .map((item) => locatedStops[item.inputIdx - 1]);

        if (middle.length === locatedStops.length) {
          optimizedLocated = middle;
        }
      }
    }
  } catch {
    // Use local TSP fallback below
  }

  if (!optimizedLocated) {
    optimizedLocated = localTspOrder(origin, locatedStops, destination);
  }

  const optimizedRoute = await calculateDrivingRoute([origin, ...optimizedLocated, destination]);
  const afterKm = optimizedRoute?.distanceKm || beforeKm;

  // Keep whichever order actually yielded shorter driving distance
  if (beforeKm > 0 && afterKm > beforeKm) {
    return {
      optimizedStops: [...locatedStops, ...unlocatedStops],
      beforeKm,
      afterKm: beforeKm,
      savedKm: 0,
      durationHours: currentRoute.durationHours,
      geometry: currentRoute.geometry,
      source: currentRoute.source,
    };
  }

  return {
    optimizedStops: [...optimizedLocated, ...unlocatedStops],
    beforeKm,
    afterKm,
    savedKm: Math.max(0, Number((beforeKm - afterKm).toFixed(1))),
    durationHours: optimizedRoute?.durationHours || currentRoute?.durationHours || 0.5,
    geometry: optimizedRoute?.geometry || currentRoute?.geometry || [],
    source: optimizedRoute?.source || 'osrm',
  };
}
