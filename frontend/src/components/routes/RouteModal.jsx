import React, { useState, useEffect, useCallback, useRef } from 'react';
import Modal from '../common/Modal';
import RouteMapPicker from './RouteMapPicker';
import { vehicleApi } from '../../api/vehicleApi';
import { orderApi } from '../../api/orderApi';
import { PriorityBadge } from '../common/Badge';
import {
  geocodeAddress,
  reverseGeocode,
  calculateDrivingRoute,
  optimizeStopsShortestPath,
} from '../../utils/routeRouting';
import {
  Route,
  MapPin,
  Gauge,
  Clock,
  Truck,
  Search,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Crosshair,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Package,
  Navigation,
} from 'lucide-react';

export default function RouteModal({ isOpen, onClose, onSave, route, isSaving, readOnly = false }) {
  const [vehicles, setVehicles] = useState([]);
  const [pendingOrders, setPendingOrders] = useState([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [selectedOrderIds, setSelectedOrderIds] = useState([]);

  const [formData, setFormData] = useState({
    routeCode: '',
    origin: '',
    destination: '',
    totalDistanceKm: '',
    estimatedDurationHours: '',
    status: 'PLANNED',
    vehicleId: '',
  });

  const [originCoords, setOriginCoords] = useState(null);
  const [destCoords, setDestCoords] = useState(null);
  const [stops, setStops] = useState([]);
  const stopsRef = useRef([]);
  const [routeGeometry, setRouteGeometry] = useState([]);

  useEffect(() => {
    stopsRef.current = stops;
  }, [stops]);

  const [pickingTarget, setPickingTarget] = useState(null);
  const [locatingKey, setLocatingKey] = useState(null);
  const [routingBusy, setRoutingBusy] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [routeInfoMsg, setRouteInfoMsg] = useState('');
  const [mapNotice, setMapNotice] = useState('');
  const [errors, setErrors] = useState({});

  const recomputeRoute = useCallback(async (oCoords, stopList, dCoords) => {
    if (!oCoords || !dCoords) {
      setRouteGeometry([]);
      return;
    }
    const locatedStops = (stopList || []).filter(
      (s) => s && Number.isFinite(s.lat) && Number.isFinite(s.lng)
    );
    const points = [oCoords, ...locatedStops, dCoords];
    setRoutingBusy(true);
    try {
      const result = await calculateDrivingRoute(points);
      if (result) {
        setRouteGeometry(result.geometry || []);
        setFormData((prev) => ({
          ...prev,
          totalDistanceKm: String(result.distanceKm),
          estimatedDurationHours: String(result.durationHours),
        }));
        setErrors((prev) => ({
          ...prev,
          totalDistanceKm: null,
          estimatedDurationHours: null,
        }));
        setMapNotice(
          result.source === 'osrm'
            ? 'Shortest driving path calculated along real road network.'
            : 'Estimated road distance calculated from coordinates.'
        );
      }
    } finally {
      setRoutingBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    setErrors({});
    setOrderSearch('');
    setPickingTarget(null);
    setRouteInfoMsg('');
    setMapNotice('');

    vehicleApi.getAllVehicles().then((res) => {
      if (res.data) setVehicles(res.data);
    });

    orderApi
      .getAllOrders({ status: 'PENDING' })
      .then((res) => {
        if (res.data) setPendingOrders(res.data);
      })
      .catch(() => setPendingOrders([]));

    if (route) {
      setFormData({
        routeCode: route.routeCode || '',
        origin: route.origin || '',
        destination: route.destination || '',
        totalDistanceKm: route.totalDistanceKm || '',
        estimatedDurationHours: route.estimatedDurationHours || '',
        status: route.status || 'PLANNED',
        vehicleId: route.vehicleId || '',
      });

      const initialOrigin =
        Number.isFinite(route.originLat) && Number.isFinite(route.originLng)
          ? { lat: route.originLat, lng: route.originLng, address: route.origin }
          : null;
      const initialDest =
        Number.isFinite(route.destinationLat) && Number.isFinite(route.destinationLng)
          ? { lat: route.destinationLat, lng: route.destinationLng, address: route.destination }
          : null;

      let parsedStops = [];
      if (route.waypointsJson) {
        try {
          const parsed = JSON.parse(route.waypointsJson);
          if (Array.isArray(parsed)) parsedStops = parsed;
        } catch {
          parsedStops = [];
        }
      }

      setOriginCoords(initialOrigin);
      setDestCoords(initialDest);
      setStops(parsedStops);
      setSelectedOrderIds([]);

      if (initialOrigin && initialDest) {
        recomputeRoute(initialOrigin, parsedStops, initialDest);
      } else {
        setRouteGeometry([]);
        // Auto-locate legacy routes without stored coordinates
        (async () => {
          const [geoO, geoD] = await Promise.all([
            !initialOrigin && route.origin ? geocodeAddress(route.origin) : Promise.resolve(null),
            !initialDest && route.destination ? geocodeAddress(route.destination) : Promise.resolve(null),
          ]);
          const resolvedO = initialOrigin || (geoO ? { ...geoO, address: route.origin } : null);
          const resolvedD = initialDest || (geoD ? { ...geoD, address: route.destination } : null);
          if (resolvedO) setOriginCoords(resolvedO);
          if (resolvedD) setDestCoords(resolvedD);
          if (resolvedO && resolvedD) {
            recomputeRoute(resolvedO, parsedStops, resolvedD);
          }
        })();
      }
    } else {
      setFormData({
        routeCode: '',
        origin: '',
        destination: '',
        totalDistanceKm: '',
        estimatedDurationHours: '',
        status: 'PLANNED',
        vehicleId: '',
      });
      setOriginCoords(null);
      setDestCoords(null);
      setStops([]);
      setSelectedOrderIds([]);
      setRouteGeometry([]);
    }
  }, [isOpen, route, recomputeRoute]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null }));
    }
  };

  const handleLocateOrigin = async () => {
    if (!formData.origin.trim()) {
      setErrors((prev) => ({ ...prev, origin: 'Enter an origin address first or use Pin on Map' }));
      return;
    }
    setLocatingKey('origin');
    setMapNotice('');
    try {
      const geo = await geocodeAddress(formData.origin);
      if (!geo) {
        setMapNotice('Address not found on map. Click "Pin" to place Origin directly on the map.');
        return;
      }
      const updatedOrigin = { lat: geo.lat, lng: geo.lng, address: formData.origin.trim() };
      setOriginCoords(updatedOrigin);
      setErrors((prev) => ({ ...prev, origin: null }));
      if (destCoords) {
        await recomputeRoute(updatedOrigin, stops, destCoords);
      } else {
        setMapNotice('Origin located. Now locate or pin Destination to compute route.');
      }
    } finally {
      setLocatingKey(null);
    }
  };

  const handleLocateDestination = async () => {
    if (!formData.destination.trim()) {
      setErrors((prev) => ({
        ...prev,
        destination: 'Enter a destination address first or use Pin on Map',
      }));
      return;
    }
    setLocatingKey('destination');
    setMapNotice('');
    try {
      const geo = await geocodeAddress(formData.destination);
      if (!geo) {
        setMapNotice('Destination not found on map. Click "Pin" to place Destination on the map.');
        return;
      }
      const updatedDest = { lat: geo.lat, lng: geo.lng, address: formData.destination.trim() };
      setDestCoords(updatedDest);
      setErrors((prev) => ({ ...prev, destination: null }));
      if (originCoords) {
        await recomputeRoute(originCoords, stops, updatedDest);
      } else {
        setMapNotice('Destination located. Now locate or pin Origin to compute route.');
      }
    } finally {
      setLocatingKey(null);
    }
  };

  const handleAddEmptyStop = () => {
    setStops((prev) => [
      ...prev,
      { id: `stop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, address: '', lat: null, lng: null },
    ]);
    setRouteInfoMsg('');
  };

  const handleLocateStop = async (index) => {
    const target = stops[index];
    if (!target || !target.address.trim()) return;

    setLocatingKey(`stop-${index}`);
    setMapNotice('');
    try {
      const geo = await geocodeAddress(target.address);
      if (!geo) {
        setMapNotice(`Stop #${index + 1} not found. Click its Pin icon to place it on the map.`);
        return;
      }
      const nextStops = stops.map((s, i) =>
        i === index ? { ...s, lat: geo.lat, lng: geo.lng } : s
      );
      setStops(nextStops);
      setRouteInfoMsg('');
      if (originCoords && destCoords) {
        await recomputeRoute(originCoords, nextStops, destCoords);
      }
    } finally {
      setLocatingKey(null);
    }
  };

  const handleMoveStop = async (index, direction) => {
    const swapIdx = index + direction;
    if (swapIdx < 0 || swapIdx >= stops.length) return;
    const nextStops = [...stops];
    [nextStops[index], nextStops[swapIdx]] = [nextStops[swapIdx], nextStops[index]];
    setStops(nextStops);
    setRouteInfoMsg('');
    if (originCoords && destCoords) {
      await recomputeRoute(originCoords, nextStops, destCoords);
    }
  };

  const handleRemoveStop = async (index) => {
    const removed = stops[index];
    const nextStops = stops.filter((_, i) => i !== index);
    setStops(nextStops);
    if (removed?.orderId) {
      setSelectedOrderIds((prev) => prev.filter((id) => id !== removed.orderId));
    }
    setRouteInfoMsg('');
    if (originCoords && destCoords) {
      await recomputeRoute(originCoords, nextStops, destCoords);
    }
  };

  const handleMapPick = async (lat, lng) => {
    const currentTarget = pickingTarget;
    setPickingTarget(null);

    const resolvedName = await reverseGeocode(lat, lng);

    if (currentTarget === 'origin') {
      const updatedOrigin = {
        lat,
        lng,
        address: formData.origin.trim() || resolvedName,
      };
      setFormData((prev) => ({
        ...prev,
        origin: prev.origin.trim() || resolvedName,
      }));
      setOriginCoords(updatedOrigin);
      setErrors((prev) => ({ ...prev, origin: null }));
      if (destCoords) {
        await recomputeRoute(updatedOrigin, stops, destCoords);
      }
    } else if (currentTarget === 'destination') {
      const updatedDest = {
        lat,
        lng,
        address: formData.destination.trim() || resolvedName,
      };
      setFormData((prev) => ({
        ...prev,
        destination: prev.destination.trim() || resolvedName,
      }));
      setDestCoords(updatedDest);
      setErrors((prev) => ({ ...prev, destination: null }));
      if (originCoords) {
        await recomputeRoute(originCoords, stops, updatedDest);
      }
    } else if (currentTarget && typeof currentTarget === 'object' && currentTarget.type === 'stop') {
      const idx = currentTarget.index;
      const nextStops = stops.map((s, i) =>
        i === idx
          ? { ...s, lat, lng, address: s.address.trim() || resolvedName }
          : s
      );
      setStops(nextStops);
      setRouteInfoMsg('');
      if (originCoords && destCoords) {
        await recomputeRoute(originCoords, nextStops, destCoords);
      }
    }
  };

  const handleToggleOrder = async (order) => {
    const isAlreadySelected = selectedOrderIds.includes(order.id);
    if (isAlreadySelected) {
      const nextIds = selectedOrderIds.filter((id) => id !== order.id);
      const nextStops = stops.filter((s) => s.orderId !== order.id);
      setSelectedOrderIds(nextIds);
      setStops(nextStops);
      setRouteInfoMsg('');
      if (originCoords && destCoords) {
        await recomputeRoute(originCoords, nextStops, destCoords);
      }
      return;
    }

    const nextIds = [...selectedOrderIds, order.id];
    setSelectedOrderIds(nextIds);
    setRouteInfoMsg('');

    const stopId = `order-${order.id}`;
    const newStop = {
      id: stopId,
      orderId: order.id,
      orderCode: order.orderId,
      address: order.destinationAddress,
      lat: null,
      lng: null,
    };

    const stopsWithNew = [...stops, newStop];
    setStops(stopsWithNew);

    const geo = await geocodeAddress(order.destinationAddress);
    if (geo) {
      const updatedStops = stopsRef.current.map((s) =>
        s.id === stopId ? { ...s, lat: geo.lat, lng: geo.lng } : s
      );
      setStops(updatedStops);
      if (originCoords && destCoords) {
        await recomputeRoute(originCoords, updatedStops, destCoords);
      }
    } else {
      setMapNotice(
        `Could not auto-locate "${order.destinationAddress}". Use the Pin icon on Stop to place it on the map.`
      );
    }
  };

  const handleOptimizeShortestPath = async () => {
    if (!originCoords || !destCoords) {
      setMapNotice('Locate or pin both Origin and Destination before optimizing stops.');
      return;
    }
    const locatedStops = stops.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng));
    if (locatedStops.length < 2) {
      setMapNotice('Locate at least 2 intermediate stops to optimize the shortest sequence.');
      return;
    }

    setOptimizing(true);
    setRouteInfoMsg('');
    try {
      const res = await optimizeStopsShortestPath(originCoords, stops, destCoords);
      if (res) {
        setStops(res.optimizedStops);
        setRouteGeometry(res.geometry || []);
        setFormData((prev) => ({
          ...prev,
          totalDistanceKm: String(res.afterKm),
          estimatedDurationHours: String(res.durationHours),
        }));
        if (res.savedKm > 0) {
          setRouteInfoMsg(
            `Shortest path applied! Reordered stops to save ${res.savedKm} km (${res.beforeKm} km → ${res.afterKm} km).`
          );
        } else {
          setRouteInfoMsg(`Stop sequence verified — already the shortest route (${res.afterKm} km).`);
        }
      }
    } finally {
      setOptimizing(false);
    }
  };

  // Payload capacity validation for selected vehicle + linked orders
  const selectedVehicle = vehicles.find(
    (v) => v.id.toString() === (formData.vehicleId || '').toString()
  );
  const selectedOrdersList = pendingOrders.filter((o) => selectedOrderIds.includes(o.id));
  const newOrdersWeight = selectedOrdersList.reduce((sum, o) => sum + (o.packageWeight || 0), 0);
  const existingVehicleLoad = selectedVehicle ? selectedVehicle.currentLoadKg || 0 : 0;
  const projectedVehicleLoad = existingVehicleLoad + newOrdersWeight;
  const isCapacityExceeded =
    selectedVehicle && projectedVehicleLoad > (selectedVehicle.maxCapacityKg || 0);

  const filteredPendingOrders = pendingOrders.filter((o) => {
    const q = orderSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (o.orderId || '').toLowerCase().includes(q) ||
      (o.customerName || '').toLowerCase().includes(q) ||
      (o.pickupAddress || '').toLowerCase().includes(q) ||
      (o.destinationAddress || '').toLowerCase().includes(q)
    );
  });

  const locatedStopsCount = stops.filter(
    (s) => s && Number.isFinite(s.lat) && Number.isFinite(s.lng)
  ).length;
  const totalWaypoints = (originCoords ? 1 : 0) + locatedStopsCount + (destCoords ? 1 : 0);

  const validate = () => {
    const errs = {};
    if (!formData.origin.trim()) errs.origin = 'Origin hub / depot is required';
    if (!formData.destination.trim()) errs.destination = 'Destination is required';
    if (!formData.totalDistanceKm || Number(formData.totalDistanceKm) <= 0) {
      errs.totalDistanceKm = 'Distance must be > 0 km (click Locate on Origin & Destination)';
    }
    if (!formData.estimatedDurationHours || Number(formData.estimatedDurationHours) <= 0) {
      errs.estimatedDurationHours = 'Estimated duration must be > 0 hrs';
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isCapacityExceeded) return;
    if (!validate()) return;

    onSave({
      ...formData,
      totalDistanceKm: parseFloat(formData.totalDistanceKm),
      estimatedDurationHours: parseFloat(formData.estimatedDurationHours),
      vehicleId: formData.vehicleId ? parseInt(formData.vehicleId, 10) : null,
      orderIds: selectedOrderIds,
      originLat: originCoords?.lat ?? null,
      originLng: originCoords?.lng ?? null,
      destinationLat: destCoords?.lat ?? null,
      destinationLng: destCoords?.lng ?? null,
      waypointsJson: JSON.stringify(stops),
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={route ? `Route Planner — ${route.routeCode}` : 'Create Delivery Transit Route'}
      maxWidth="max-w-5xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT COLUMN: Route Fields, Stops & Order Linking */}
          <div className="lg:col-span-6 space-y-4 max-h-[70vh] overflow-y-auto pr-1">
            {/* Route Code & Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-ups-text-dark mb-1">
                  Route Code
                </label>
                <div className="relative">
                  <Route className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    name="routeCode"
                    value={formData.routeCode}
                    onChange={handleChange}
                    disabled={!!route}
                    placeholder="Auto-generated if blank"
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ups-gold disabled:bg-gray-100 disabled:text-gray-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ups-text-dark mb-1">
                  Route Status
                </label>
                <select
                  name="status"
                  value={formData.status}
                  onChange={handleChange}
                  className="w-full px-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ups-gold bg-white"
                >
                  <option value="PLANNED">PLANNED</option>
                  <option value="IN_PROGRESS">IN_PROGRESS</option>
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="DELAYED">DELAYED</option>
                </select>
              </div>
            </div>

            {/* Origin Location */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold uppercase tracking-wider text-ups-text-dark">
                  Origin / Pickup Location <span className="text-rose-500">*</span>
                </label>
                {originCoords && (
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                    Pinned ({originCoords.lat.toFixed(3)}, {originCoords.lng.toFixed(3)})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <MapPin className="w-4 h-4 text-emerald-600 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    name="origin"
                    value={formData.origin}
                    onChange={handleChange}
                    placeholder="e.g. 1200 Techwood Dr NW, Atlanta, GA"
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ups-gold"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleLocateOrigin}
                  disabled={locatingKey === 'origin'}
                  className="px-3 py-2 rounded-lg bg-ups-brown hover:bg-ups-brown-light text-white font-semibold text-xs inline-flex items-center gap-1 shrink-0 disabled:opacity-60"
                >
                  {locatingKey === 'origin' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5 text-ups-gold" />
                  )}
                  Locate
                </button>
                <button
                  type="button"
                  onClick={() => setPickingTarget(pickingTarget === 'origin' ? null : 'origin')}
                  title="Pick Origin on Map"
                  className={`p-2 rounded-lg border text-xs shrink-0 transition-colors ${
                    pickingTarget === 'origin'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'border-gray-300 text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <Crosshair className="w-4 h-4" />
                </button>
              </div>
              {errors.origin && <p className="text-xs text-rose-500 mt-1">{errors.origin}</p>}
            </div>

            {/* Intermediate Delivery Stops */}
            <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h4 className="text-xs font-bold text-ups-brown uppercase tracking-wider flex items-center gap-1.5">
                    <Navigation className="w-3.5 h-3.5 text-ups-gold" />
                    Delivery Stops ({stops.length})
                  </h4>
                  <p className="text-[11px] text-gray-500">
                    Add stops manually or link orders below, then optimize shortest order.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {locatedStopsCount >= 2 && originCoords && destCoords && (
                    <button
                      type="button"
                      onClick={handleOptimizeShortestPath}
                      disabled={optimizing}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-ups-brown hover:bg-black text-ups-gold font-bold text-[11px] shadow-xs transition-all disabled:opacity-60"
                    >
                      {optimizing ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Route className="w-3 h-3" />
                      )}
                      {optimizing ? 'Optimizing...' : 'Optimize Shortest Path'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleAddEmptyStop}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-ups-gold hover:bg-ups-gold-hover text-ups-brown font-bold text-[11px] shadow-xs"
                  >
                    <Plus className="w-3 h-3" />
                    Add Stop
                  </button>
                </div>
              </div>

              {routeInfoMsg && (
                <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{routeInfoMsg}</span>
                </div>
              )}

              {stops.length === 0 ? (
                <p className="text-[11px] text-gray-400 italic py-1">
                  No intermediate stops added. Direct Origin → Destination route or link orders below.
                </p>
              ) : (
                <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                  {stops.map((stop, idx) => (
                    <div
                      key={stop.id}
                      className="p-2 rounded-lg bg-white border border-gray-200 flex items-center gap-1.5"
                    >
                      <span className="w-5 h-5 rounded-full bg-ups-gold text-ups-brown font-extrabold text-[10px] flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        {stop.orderCode && (
                          <span className="text-[10px] font-mono font-bold text-ups-brown mr-1.5">
                            [{stop.orderCode}]
                          </span>
                        )}
                        <input
                          type="text"
                          value={stop.address}
                          onChange={(e) => {
                            const val = e.target.value;
                            setStops((prev) =>
                              prev.map((s, i) => (i === idx ? { ...s, address: val } : s))
                            );
                          }}
                          placeholder="Stop address or city..."
                          className="w-full text-xs border-b border-transparent focus:border-ups-gold focus:outline-none py-0.5 bg-transparent"
                        />
                        <div className="text-[10px] text-gray-400">
                          {Number.isFinite(stop.lat)
                            ? `Located (${stop.lat.toFixed(3)}, ${stop.lng.toFixed(3)})`
                            : 'Not located yet — click Locate or Pin'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleLocateStop(idx)}
                        disabled={locatingKey === `stop-${idx}`}
                        title="Locate stop address"
                        className="p-1.5 rounded bg-gray-100 hover:bg-gray-200 text-ups-brown text-[11px]"
                      >
                        {locatingKey === `stop-${idx}` ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Search className="w-3 h-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPickingTarget(
                            pickingTarget?.type === 'stop' && pickingTarget.index === idx
                              ? null
                              : { type: 'stop', index: idx }
                          )
                        }
                        title="Pin stop on map"
                        className={`p-1.5 rounded text-[11px] ${
                          pickingTarget?.type === 'stop' && pickingTarget.index === idx
                            ? 'bg-ups-gold text-ups-brown'
                            : 'bg-gray-100 hover:bg-gray-200 text-gray-600'
                        }`}
                      >
                        <Crosshair className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveStop(idx, -1)}
                        disabled={idx === 0}
                        title="Move up"
                        className="p-1 text-gray-400 hover:text-ups-brown disabled:opacity-30"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveStop(idx, 1)}
                        disabled={idx === stops.length - 1}
                        title="Move down"
                        className="p-1 text-gray-400 hover:text-ups-brown disabled:opacity-30"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveStop(idx)}
                        title="Remove stop"
                        className="p-1 text-rose-500 hover:text-rose-700"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Destination Location */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-bold uppercase tracking-wider text-ups-text-dark">
                  Destination Location <span className="text-rose-500">*</span>
                </label>
                {destCoords && (
                  <span className="text-[10px] font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full">
                    Pinned ({destCoords.lat.toFixed(3)}, {destCoords.lng.toFixed(3)})
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <MapPin className="w-4 h-4 text-rose-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    name="destination"
                    value={formData.destination}
                    onChange={handleChange}
                    placeholder="e.g. 3393 Peachtree Rd NE, Atlanta, GA"
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ups-gold"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleLocateDestination}
                  disabled={locatingKey === 'destination'}
                  className="px-3 py-2 rounded-lg bg-ups-brown hover:bg-ups-brown-light text-white font-semibold text-xs inline-flex items-center gap-1 shrink-0 disabled:opacity-60"
                >
                  {locatingKey === 'destination' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5 text-ups-gold" />
                  )}
                  Locate
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPickingTarget(pickingTarget === 'destination' ? null : 'destination')
                  }
                  title="Pick Destination on Map"
                  className={`p-2 rounded-lg border text-xs shrink-0 transition-colors ${
                    pickingTarget === 'destination'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'border-gray-300 text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  <Crosshair className="w-4 h-4" />
                </button>
              </div>
              {errors.destination && (
                <p className="text-xs text-rose-500 mt-1">{errors.destination}</p>
              )}
            </div>

            {/* Vehicle Assignment */}
            <div>
              <label className="block text-xs font-semibold text-ups-text-dark mb-1">
                Assign Carrier Vehicle
              </label>
              <div className="relative">
                <Truck className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                <select
                  name="vehicleId"
                  value={formData.vehicleId}
                  onChange={handleChange}
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ups-gold bg-white"
                >
                  <option value="">No Vehicle Assigned (Unallocated)</option>
                  {vehicles.map((v) => {
                    const free = Math.max(0, v.maxCapacityKg - v.currentLoadKg);
                    return (
                      <option key={v.id} value={v.id} disabled={v.status === 'MAINTENANCE'}>
                        {v.vehicleNumber} ({v.model}) — Free: {free.toFixed(0)} kg / Max:{' '}
                        {v.maxCapacityKg} kg {v.status === 'MAINTENANCE' ? '[Maintenance]' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Link Pending Delivery Orders */}
            <div className="p-3.5 rounded-xl bg-white border border-gray-200 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-ups-brown">
                <span className="flex items-center gap-1.5 uppercase tracking-wider">
                  <Package className="w-3.5 h-3.5 text-ups-gold" />
                  Link Delivery Orders ({selectedOrderIds.length} selected)
                </span>
                <span className="font-mono text-gray-700">{newOrdersWeight.toFixed(1)} kg</span>
              </div>

              {isCapacityExceeded && (
                <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Overload prevented: {projectedVehicleLoad.toFixed(1)} kg exceeds{' '}
                    {selectedVehicle.vehicleNumber} max ({selectedVehicle.maxCapacityKg} kg).
                  </span>
                </div>
              )}

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Filter pending orders by ID, customer, or address..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-ups-gold"
                />
              </div>

              <div className="max-h-36 overflow-y-auto divide-y divide-gray-100 border border-gray-100 rounded-lg">
                {filteredPendingOrders.length === 0 ? (
                  <p className="text-[11px] text-gray-400 text-center py-3">
                    No pending unallocated orders available.
                  </p>
                ) : (
                  filteredPendingOrders.map((order) => {
                    const checked = selectedOrderIds.includes(order.id);
                    return (
                      <label
                        key={order.id}
                        className={`flex items-start justify-between gap-2 p-2.5 cursor-pointer text-xs ${
                          checked ? 'bg-amber-50/70' : 'hover:bg-gray-50'
                        }`}
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleOrder(order)}
                            className="mt-0.5 rounded text-ups-gold focus:ring-ups-gold border-gray-300"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-ups-brown">
                                {order.orderId}
                              </span>
                              <span className="font-semibold text-gray-700 truncate">
                                {order.customerName}
                              </span>
                              <PriorityBadge priority={order.priority} />
                            </div>
                            <p className="text-[11px] text-gray-500 truncate">
                              To: {order.destinationAddress}
                            </p>
                          </div>
                        </div>
                        <span className="font-bold text-gray-800 shrink-0">
                          {order.packageWeight} kg
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Interactive Map & Telemetry */}
          <div className="lg:col-span-6 space-y-4">
            <RouteMapPicker
              origin={originCoords}
              destination={destCoords}
              stops={stops}
              routeGeometry={routeGeometry}
              pickingTarget={pickingTarget}
              onMapPick={handleMapPick}
              onCancelPick={() => setPickingTarget(null)}
            />

            {mapNotice && (
              <div className="px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-2">
                <span>{mapNotice}</span>
                {routingBusy && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
              </div>
            )}

            {/* Route Summary & Telemetry */}
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-ups-brown uppercase tracking-wider">
                  Route Summary & Telemetry
                </h4>
                {originCoords && destCoords && (
                  <button
                    type="button"
                    onClick={() => recomputeRoute(originCoords, stops, destCoords)}
                    disabled={routingBusy}
                    className="text-[11px] font-semibold text-ups-brown hover:underline inline-flex items-center gap-1"
                  >
                    {routingBusy ? 'Calculating...' : 'Recalculate Road Path'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 rounded-lg bg-white border border-gray-200">
                  <span className="text-[10px] font-bold text-gray-400 uppercase block">
                    Distance (km)
                  </span>
                  <div className="flex items-center gap-1 mt-1">
                    <Gauge className="w-3.5 h-3.5 text-ups-gold shrink-0" />
                    <input
                      type="number"
                      step="0.1"
                      min="0.5"
                      name="totalDistanceKm"
                      value={formData.totalDistanceKm}
                      onChange={handleChange}
                      placeholder="Auto"
                      className="w-full text-sm font-bold text-ups-brown focus:outline-none bg-transparent"
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-white border border-gray-200">
                  <span className="text-[10px] font-bold text-gray-400 uppercase block">
                    Est. Duration (hrs)
                  </span>
                  <div className="flex items-center gap-1 mt-1">
                    <Clock className="w-3.5 h-3.5 text-ups-gold shrink-0" />
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      name="estimatedDurationHours"
                      value={formData.estimatedDurationHours}
                      onChange={handleChange}
                      placeholder="Auto"
                      className="w-full text-sm font-bold text-ups-brown focus:outline-none bg-transparent"
                    />
                  </div>
                </div>

                <div className="p-2.5 rounded-lg bg-white border border-gray-200">
                  <span className="text-[10px] font-bold text-gray-400 uppercase block">
                    Waypoints
                  </span>
                  <div className="text-sm font-bold text-ups-brown mt-1">
                    {totalWaypoints} pts
                  </div>
                  <span className="text-[10px] text-gray-400">
                    {locatedStopsCount} intermediate
                  </span>
                </div>

                <div className="p-2.5 rounded-lg bg-white border border-gray-200">
                  <span className="text-[10px] font-bold text-gray-400 uppercase block">
                    Carrier Load
                  </span>
                  <div className="text-xs font-bold text-ups-brown mt-1 truncate">
                    {selectedVehicle ? selectedVehicle.vehicleNumber : 'Unassigned'}
                  </div>
                  <span className="text-[10px] text-gray-400">
                    {selectedVehicle
                      ? `${projectedVehicleLoad.toFixed(0)} / ${selectedVehicle.maxCapacityKg} kg`
                      : `${selectedOrderIds.length} order(s)`}
                  </span>
                </div>
              </div>

              {(errors.totalDistanceKm || errors.estimatedDurationHours) && (
                <p className="text-xs text-rose-500">
                  {errors.totalDistanceKm || errors.estimatedDurationHours}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between gap-3 pt-4 border-t border-gray-200">
          {readOnly ? (
            <span className="text-xs text-ups-text-muted">
              Map preview mode — Admin role required to save route changes.
            </span>
          ) : (
            <span />
          )}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
            >
              {readOnly ? 'Close' : 'Cancel'}
            </button>
            {!readOnly && (
              <button
                type="submit"
                disabled={isSaving || isCapacityExceeded}
                className="px-5 py-2 text-sm font-bold text-ups-brown bg-ups-gold hover:bg-ups-gold-hover rounded-lg shadow-sm transition-all disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : route ? 'Update Route' : 'Create Route'}
              </button>
            )}
          </div>
        </div>
      </form>
    </Modal>
  );
}
