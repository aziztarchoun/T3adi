import { memo, useCallback, useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, MapMouseEvent } from "maplibre-gl";
import type { FeatureCollection } from "geojson";
import type { ReportDto, RouteOptionDto } from "@road-safety-map/shared";
import type { ReportBounds } from "../api/reports";
import type { UserLocation } from "../hooks/useUserLocation";

const TUNIS_CENTER: [number, number] = [10.1815, 36.8065];
const DEFAULT_ZOOM = 12;
const USER_LOCATION_ZOOM = 14;
const DRIVING_ZOOM = 16;
// The map moves every second while driving, so load a wider area less often.
const DRIVING_BOUNDS_MAX_AGE_MS = 45_000;
// The app covers Tunisia only. Keeping the view inside this box also cuts
// tile requests outside the country.
const TUNISIA_MAX_BOUNDS: [[number, number], [number, number]] = [
  [7.2, 29.7],
  [11.9, 37.9],
];

// MapTiler is our tile provider (see docs/PROJECT_PLAN.md Phase 3) — a
// free-tier key restricted to this site's domain in the MapTiler dashboard,
// not a server secret. When no key is set, fall back to the free
// OpenFreeMap vector style so the app still works out of the box.
const MAPTILER_KEY = import.meta.env.VITE_MAPTILER_KEY;
const WEB_BASE_URL =
  (
    import.meta as ImportMeta & {
      env?: Record<string, string | undefined>;
    }
  ).env?.BASE_URL ?? "/";
// dataviz = clean, desaturated base built for data overlays.
// positron = Carto-inspired minimal style for the no-key / fallback case.
const FALLBACK_STYLE_URL = "https://tiles.openfreemap.org/styles/positron";
const STYLE_URL = MAPTILER_KEY
  ? `https://api.maptiler.com/maps/dataviz/style.json?key=${MAPTILER_KEY}`
  : FALLBACK_STYLE_URL;
const LABEL_FONTS = [
  "Noto Sans Bold",
  "Open Sans Bold",
  "Arial Unicode MS Bold",
];

const routeColors: Record<RouteOptionDto["riskLabel"], string> = {
  low: "#16a34a",
  moderate: "#f59e0b",
  high: "#dc2626",
};

function markerColor(report: ReportDto): string {
  if (report.status === "resolved") return "#22c55e";
  if (report.severity === "blocked") return "#111827";
  if (report.severity === "dangerous") return "#dc2626";
  if (report.severity === "caution") return "#FBB615";
  return "#16a34a";
}

function iconName(report: ReportDto): string {
  if (report.status === "resolved") return `safe-${report.type}`;
  return `${report.severity}-${report.type}`;
}

async function loadMarkerImages(map: maplibregl.Map): Promise<void> {
  const severities = ["safe", "caution", "dangerous", "blocked"];
  const types = [
    "flooding",
    "pothole",
    "blocked",
    "accident_obstacle",
    "other",
  ];
  await Promise.allSettled(
    severities.flatMap((sev) =>
      types.map(async (type) => {
        const name = `${sev}-${type}`;
        try {
          const result = await map.loadImage(
            `${WEB_BASE_URL}assets/markers/${name}.png`,
          );
          map.addImage(name, result.data, { pixelRatio: 4 });
        } catch {
          // image failed to load; feature will fall back to circle layer
        }
      }),
    ),
  );
}

interface MapViewProps {
  reports: ReportDto[];
  userLocation?: UserLocation | null;
  /** Keeps the map on the car, facing the direction of travel. */
  driving?: boolean;
  /** Where the map opens, before anything else moves it. */
  initialCenter?: { lat: number; lng: number } | null;
  onLocateRequest?: () => void;
  onMapClick?: (location: { lat: number; lng: number }) => void;
  searchLocation?: { lat: number; lng: number; zoom?: number } | null;
  placePin?: { lat: number; lng: number } | null;
  onMapDrag?: () => void;
  onRouteSelect?: (index: number) => void;
  onReportSelect?: (report: ReportDto) => void;
  onBoundsChange?: (bounds: ReportBounds) => void;
  routes?: RouteOptionDto[] | null;
  selectedRouteIndex?: number;
  highlightedPosition?: { lat: number; lng: number } | null;
  mapLabels: {
    mapControls: string;
    zoomIn: string;
    zoomOut: string;
    centerLocation: string;
  };
}

const EMPTY_COLLECTION: FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

function addMapLayers(map: maplibregl.Map) {
  // ── Route sources ────────────────────────────────────────────────────────
  map.addSource("route-alternatives", {
    type: "geojson",
    data: EMPTY_COLLECTION,
  });
  map.addLayer({
    id: "route-alternatives-line",
    type: "line",
    source: "route-alternatives",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": "#6B7F8E",
      "line-width": 6,
      "line-opacity": 0.7,
    },
  });

  map.addSource("route-selected", { type: "geojson", data: EMPTY_COLLECTION });
  // Soft glow behind the selected route so it lifts off the basemap
  map.addLayer({
    id: "route-selected-glow",
    type: "line",
    source: "route-selected",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": ["get", "color"],
      "line-width": 20,
      "line-opacity": 0.1,
      "line-blur": 8,
    },
  });
  map.addLayer({
    id: "route-selected-casing",
    type: "line",
    source: "route-selected",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": "#ffffff",
      "line-width": 10,
      "line-opacity": 1,
    },
  });
  map.addLayer({
    id: "route-selected-line",
    type: "line",
    source: "route-selected",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": ["get", "color"],
      "line-width": 6,
    },
  });

  // ── Report markers ────────────────────────────────────────────────────────
  map.addSource("reports", {
    type: "geojson",
    data: EMPTY_COLLECTION,
    cluster: true,
    clusterMaxZoom: 15,
    clusterRadius: 55,
  });
  map.addLayer({
    id: "reports-clusters",
    type: "circle",
    source: "reports",
    filter: ["has", "point_count"],
    paint: {
      "circle-color": "#0f283c",
      "circle-radius": ["step", ["get", "point_count"], 15, 10, 20, 50, 26],
      "circle-stroke-width": 2.5,
      "circle-stroke-color": "#ffffff",
      "circle-opacity": 0.95,
    },
  });
  map.addLayer({
    id: "reports-cluster-count",
    type: "symbol",
    source: "reports",
    filter: ["has", "point_count"],
    layout: {
      "text-field": ["get", "point_count_abbreviated"],
      "text-font": LABEL_FONTS,
      "text-size": 12,
    },
    paint: { "text-color": "#ffffff" },
  });
  map.addLayer({
    id: "reports-points-bg",
    type: "circle",
    source: "reports",
    filter: ["!", ["has", "point_count"]],
    paint: {
      "circle-color": ["get", "color"],
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 7, 16, 11],
      "circle-stroke-width": 2.5,
      "circle-stroke-color": "#ffffff",
      "circle-opacity": 1,
    },
  });
  map.addLayer({
    id: "reports-points",
    type: "symbol",
    source: "reports",
    filter: ["!", ["has", "point_count"]],
    layout: {
      "icon-image": ["get", "icon"],
      "icon-size": 1,
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
    paint: {
      "icon-opacity": ["get", "opacity"],
    },
  });
}

export default memo(function MapView({
  reports,
  userLocation,
  driving = false,
  initialCenter,
  onLocateRequest,
  onMapClick,
  searchLocation,
  placePin,
  onMapDrag,
  onRouteSelect,
  onReportSelect,
  onBoundsChange,
  routes,
  selectedRouteIndex = 0,
  highlightedPosition,
  mapLabels,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const callbacksRef = useRef({
    onMapClick,
    onMapDrag,
    onRouteSelect,
    onReportSelect,
    onBoundsChange,
  });
  callbacksRef.current = {
    onMapClick,
    onMapDrag,
    onRouteSelect,
    onReportSelect,
    onBoundsChange,
  };
  const reportsByIdRef = useRef(new Map<string, ReportDto>());
  reportsByIdRef.current = new Map(
    reports.map((report) => [report.id, report]),
  );
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const endpointMarkersRef = useRef<maplibregl.Marker[]>([]);
  const highlightMarkerRef = useRef<maplibregl.Marker | null>(null);
  const hasCenteredOnUserRef = useRef(false);
  const isFollowingRef = useRef(false);
  const isDrivingRef = useRef(driving);
  isDrivingRef.current = driving;
  const drivingAreaRef = useRef<{
    bounds: maplibregl.LngLatBounds;
    at: number;
  } | null>(null);
  // A chosen place or route decides the view, not a late GPS fix.
  const isMapInUseRef = useRef(false);
  isMapInUseRef.current = Boolean(placePin || routes?.length);

  const routeIndex =
    routes && routes[selectedRouteIndex] ? selectedRouteIndex : 0;
  const selectedRoute = routes?.[routeIndex] ?? null;
  const routesRef = useRef(routes);
  routesRef.current = routes;
  // Changes with the trip itself, not when another option is selected.
  const routesKey = (routes ?? [])
    .map(
      ({ geometry, distanceMeters }) =>
        `${geometry[0]?.join()}>${geometry.at(-1)?.join()}:${distanceMeters}`,
    )
    .join("|");

  // Create the map once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = new maplibregl.Map({
      container,
      style: STYLE_URL,
      center: initialCenter
        ? [initialCenter.lng, initialCenter.lat]
        : TUNIS_CENTER,
      zoom: DEFAULT_ZOOM,
      maxBounds: TUNISIA_MAX_BOUNDS,
      minZoom: 5,
      maxZoom: 18,
      renderWorldCopies: false,
      // Keep the last frame in the WebGL buffer. Some browsers and GPUs show
      // transparent patches (the container background) when the buffer is
      // cleared between frames or after a resize.
      canvasContextAttributes: { preserveDrawingBuffer: true },
      attributionControl: false,
    });
    mapRef.current = map;

    // If the MapTiler key is domain-restricted, the style JSON returns 403
    // before 'load' fires. Fall back to OpenFreeMap so the map stays
    // functional when accessed from a LAN IP or unlisted origin.
    let layersAdded = false;
    let styleFallbackUsed = false;
    map.on("error", (e) => {
      const status = (e.error as { status?: number }).status;
      if (
        MAPTILER_KEY &&
        !styleFallbackUsed &&
        !layersAdded &&
        status != null &&
        status >= 400
      ) {
        styleFallbackUsed = true;
        map.setStyle(FALLBACK_STYLE_URL);
      }
    });

    let moveTimeout: number | undefined;

    const emitBounds = () => {
      let bounds = map.getBounds();
      if (isDrivingRef.current) {
        const loaded = drivingAreaRef.current;
        if (
          loaded &&
          Date.now() - loaded.at < DRIVING_BOUNDS_MAX_AGE_MS &&
          loaded.bounds.contains(bounds.getSouthWest()) &&
          loaded.bounds.contains(bounds.getNorthEast())
        ) {
          return;
        }
        const height = bounds.getNorth() - bounds.getSouth();
        const width = bounds.getEast() - bounds.getWest();
        bounds = new maplibregl.LngLatBounds(
          [bounds.getWest() - width, bounds.getSouth() - height],
          [bounds.getEast() + width, bounds.getNorth() + height],
        );
        drivingAreaRef.current = { bounds, at: Date.now() };
      }
      callbacksRef.current.onBoundsChange?.({
        south: bounds.getSouth(),
        west: bounds.getWest(),
        north: bounds.getNorth(),
        east: bounds.getEast(),
      });
    };
    const handleMoveEnd = () => {
      window.clearTimeout(moveTimeout);
      moveTimeout = window.setTimeout(emitBounds, 200);
    };

    const handleClick = (event: MapMouseEvent) => {
      // Markers and routes are drawn a moment after the map appears. Until
      // then, a tap can only mean the place itself.
      if (!map.getLayer("reports-points")) {
        callbacksRef.current.onMapClick?.({
          lat: event.lngLat.lat,
          lng: event.lngLat.lng,
        });
        return;
      }
      const cluster = map.queryRenderedFeatures(event.point, {
        layers: ["reports-clusters", "reports-cluster-count"],
      })[0];
      if (cluster) {
        const clusterId = Number(cluster.properties?.cluster_id);
        const source = map.getSource("reports") as GeoJSONSource | undefined;
        const coordinates = (
          cluster.geometry as { coordinates?: [number, number] }
        ).coordinates;
        if (source && Number.isFinite(clusterId) && coordinates) {
          void source.getClusterExpansionZoom(clusterId).then((zoom) => {
            map.easeTo({
              center: [coordinates[0], coordinates[1]],
              zoom: Math.min(zoom, 18),
              duration: 500,
            });
          });
        }
        return;
      }
      const reportFeature = map.queryRenderedFeatures(event.point, {
        layers: ["reports-points", "reports-points-bg"],
      })[0];
      const reportId = reportFeature?.properties?.id;
      if (typeof reportId === "string") {
        const report = reportsByIdRef.current.get(reportId);
        if (report) {
          callbacksRef.current.onReportSelect?.(report);
          return;
        }
      }
      // A finger is wider than the line, so look around the tap.
      const { x, y } = event.point;
      const alternative = map.queryRenderedFeatures(
        [
          [x - 12, y - 12],
          [x + 12, y + 12],
        ],
        { layers: ["route-alternatives-line"] },
      )[0];
      if (alternative) {
        callbacksRef.current.onRouteSelect?.(
          Number(alternative.properties?.index),
        );
        return;
      }
      callbacksRef.current.onMapClick?.({
        lat: event.lngLat.lat,
        lng: event.lngLat.lng,
      });
    };

    map.on("load", () => {
      if (layersAdded) return;
      layersAdded = true;
      void loadMarkerImages(map).then(() => {
        // The map may have been removed while the images were loading.
        if (mapRef.current !== map) return;
        addMapLayers(map);
        for (const layer of [
          "reports-clusters",
          "reports-cluster-count",
          "reports-points",
          "reports-points-bg",
        ]) {
          map.on("mouseenter", layer, () => {
            map.getCanvas().style.cursor = "pointer";
          });
          map.on("mouseleave", layer, () => {
            map.getCanvas().style.cursor = "";
          });
        }
        map.resize();
        setMapReady(true);
        emitBounds();
      });
    });
    map.on("click", handleClick);
    map.on("dragstart", () => {
      isFollowingRef.current = false;
      callbacksRef.current.onMapDrag?.();
    });
    map.on("moveend", handleMoveEnd);

    // Keep the canvas in sync with the container: window resizing, mobile
    // address bar moves, rotation, and tab return.
    let resizeTimeout: number | undefined;
    const scheduleResize = () => {
      window.clearTimeout(resizeTimeout);
      resizeTimeout = window.setTimeout(() => {
        map.resize();
        map.triggerRepaint();
      }, 50);
    };
    const resizeObserver = new ResizeObserver(scheduleResize);
    resizeObserver.observe(container);
    window.addEventListener("resize", scheduleResize);
    window.addEventListener("orientationchange", scheduleResize);
    window.visualViewport?.addEventListener("resize", scheduleResize);
    document.addEventListener("visibilitychange", scheduleResize);

    return () => {
      window.clearTimeout(moveTimeout);
      window.clearTimeout(resizeTimeout);
      resizeObserver.disconnect();
      window.removeEventListener("resize", scheduleResize);
      window.removeEventListener("orientationchange", scheduleResize);
      window.visualViewport?.removeEventListener("resize", scheduleResize);
      document.removeEventListener("visibilitychange", scheduleResize);
      map.off("click", handleClick);
      map.off("moveend", handleMoveEnd);
      map.remove();
      mapRef.current = null;
      userMarkerRef.current = null;
      hasCenteredOnUserRef.current = false;
      endpointMarkersRef.current = [];
      setMapReady(false);
    };
    // The opening position is read once; later changes must not rebuild the map.
  }, []);

  // Reports → clustered GeoJSON source.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const source = map.getSource("reports") as GeoJSONSource | undefined;
    if (!source) return;
    const features = reports.map((report) => ({
      type: "Feature" as const,
      properties: {
        id: report.id,
        color: markerColor(report),
        icon: iconName(report),
        opacity: report.status === "resolved" ? 0.6 : 1,
      },
      geometry: {
        type: "Point" as const,
        coordinates: [report.lng, report.lat] as [number, number],
      },
    }));
    source.setData({ type: "FeatureCollection", features });
  }, [reports, mapReady]);

  // Routes → line sources and endpoints.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const selectedSource = map.getSource("route-selected") as
      GeoJSONSource | undefined;
    const altSource = map.getSource("route-alternatives") as
      GeoJSONSource | undefined;
    if (!selectedSource || !altSource) return;

    const toLineFeature = (route: RouteOptionDto) => ({
      type: "Feature" as const,
      properties: {
        color: routeColors[route.riskLabel],
        index: routes?.indexOf(route) ?? 0,
      },
      geometry: {
        type: "LineString" as const,
        coordinates: route.geometry.map(
          ([lat, lng]) => [lng, lat] as [number, number],
        ),
      },
    });

    selectedSource.setData(
      selectedRoute
        ? {
            type: "FeatureCollection",
            features: [toLineFeature(selectedRoute)],
          }
        : EMPTY_COLLECTION,
    );
    altSource.setData(
      routes
        ? {
            type: "FeatureCollection",
            features: routes
              .filter((_, index) => index !== routeIndex)
              .map(toLineFeature),
          }
        : EMPTY_COLLECTION,
    );

    for (const marker of endpointMarkersRef.current) marker.remove();
    endpointMarkersRef.current = [];
    if (selectedRoute && selectedRoute.geometry.length > 0) {
      const start = selectedRoute.geometry[0];
      const end = selectedRoute.geometry[selectedRoute.geometry.length - 1];
      if (start && end) {
        const addEndpoint = (
          label: string,
          color: string,
          coordinates: [number, number],
        ) => {
          const element = document.createElement("div");
          element.className = "t3adi-pin-wrapper";
          element.innerHTML = `<span class="t3adi-route-endpoint" style="--endpoint-color:${color}">${label}</span>`;
          const marker = new maplibregl.Marker({
            element,
            anchor: "center",
          })
            .setLngLat(coordinates)
            .addTo(map);
          endpointMarkersRef.current.push(marker);
        };
        // While driving, the start marker would cover the car.
        if (!driving) addEndpoint("A", "#0f283c", [start[1], start[0]]);
        addEndpoint("B", "#03ab82", [end[1], end[0]]);
      }
    }
  }, [routes, routeIndex, selectedRoute, mapReady, driving]);

  // Fit the map to every option once, so switching between them compares
  // routes on the same view.
  useEffect(() => {
    const map = mapRef.current;
    // While driving the map follows the car. It shows the trip again after.
    if (!map || !mapReady || !routesKey || driving) return;
    const points = (routesRef.current ?? []).flatMap((route) => route.geometry);
    if (points.length === 0) return;
    let south = Number.POSITIVE_INFINITY;
    let north = Number.NEGATIVE_INFINITY;
    let west = Number.POSITIVE_INFINITY;
    let east = Number.NEGATIVE_INFINITY;
    for (const [lat, lng] of points) {
      south = Math.min(south, lat);
      north = Math.max(north, lat);
      west = Math.min(west, lng);
      east = Math.max(east, lng);
    }
    // Keep both ends clear of the search bar and the route card.
    const { clientWidth, clientHeight } = map.getContainer();
    const isWide = clientWidth >= 768;
    const isRtl = document.documentElement.dir === "rtl";
    const controlsSide = 84; // zoom buttons
    const cardSide = isWide ? Math.min(440, clientWidth * 0.55) : 48;
    map.fitBounds(
      [
        [west, south],
        [east, north],
      ],
      {
        padding: {
          top: 160,
          bottom: isWide ? 60 : Math.min(270, clientHeight * 0.42),
          left: isRtl ? controlsSide : cardSide,
          right: isRtl ? cardSide : controlsSide,
        },
        maxZoom: 15,
        bearing: 0,
        duration: 600,
      },
    );
  }, [routesKey, mapReady, driving]);

  // Search result pans the map.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !searchLocation) return;
    map.easeTo({
      center: [searchLocation.lng, searchLocation.lat],
      ...(searchLocation.zoom ? { zoom: searchLocation.zoom } : {}),
      duration: 800,
    });
  }, [searchLocation, mapReady]);

  // Pin on the chosen place. On phones, keep it clear of the bottom card.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !placePin) return;
    const element = document.createElement("div");
    element.className = "t3adi-place-pin";
    element.innerHTML =
      '<svg width="34" height="44" viewBox="0 0 34 44" aria-hidden="true"><path d="M17 1.500C8.400 1.500 1.500 8.400 1.500 17 1.500 28.500 17 42.500 17 42.500S32.500 28.500 32.500 17C32.500 8.400 25.600 1.500 17 1.500Z" fill="#0F283C" stroke="#ffffff" stroke-width="2.500"/><circle cx="17" cy="17" r="5.500" fill="#FBB615"/></svg>';
    const position: [number, number] = [placePin.lng, placePin.lat];
    const marker = new maplibregl.Marker({ element, anchor: "bottom" })
      .setLngLat(position)
      .addTo(map);
    const visibleHeight = map.getContainer().clientHeight - 230;
    if (map.project(position).y > visibleHeight && !map.isMoving()) {
      map.easeTo({ center: position, duration: 400 });
    }
    return () => {
      marker.remove();
    };
  }, [placePin]);

  // The blue dot follows the user. The map only moves for the first position,
  // so a driver can look around without being pulled back.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !userLocation) return;
    if (!hasCenteredOnUserRef.current) {
      hasCenteredOnUserRef.current = true;
      if (!isMapInUseRef.current) {
        map.jumpTo({
          center: [userLocation.lng, userLocation.lat],
          zoom: USER_LOCATION_ZOOM,
        });
      }
    }
    if (!userMarkerRef.current) {
      const element = document.createElement("div");
      element.className = "t3adi-user-dot";
      userMarkerRef.current = new maplibregl.Marker({
        element,
        rotationAlignment: "map",
      })
        .setLngLat([userLocation.lng, userLocation.lat])
        .addTo(map);
    } else {
      userMarkerRef.current.setLngLat([userLocation.lng, userLocation.lat]);
    }
    userMarkerRef.current.setRotation(userLocation.heading ?? 0);
  }, [userLocation, mapReady]);

  const followUser = useCallback(() => {
    const map = mapRef.current;
    if (!map || !userLocation) return;
    const { heading } = userLocation;
    map.easeTo({
      center: [userLocation.lng, userLocation.lat],
      zoom: DRIVING_ZOOM,
      ...(heading == null ? {} : { bearing: heading }),
      // The car sits low on the screen, leaving room for the road ahead.
      offset: [0, map.getContainer().clientHeight * 0.18],
      duration: 900,
      easing: (progress) => progress,
    });
  }, [userLocation]);

  useEffect(() => {
    isFollowingRef.current = driving;
    drivingAreaRef.current = null;
    userMarkerRef.current?.getElement().classList.toggle("is-driving", driving);
  }, [driving]);

  useEffect(() => {
    if (driving && mapReady && isFollowingRef.current) followUser();
  }, [driving, mapReady, followUser]);

  // Pulsing ring on the newly submitted report marker.
  useEffect(() => {
    const map = mapRef.current;
    if (highlightMarkerRef.current) {
      highlightMarkerRef.current.remove();
      highlightMarkerRef.current = null;
    }
    if (!map || !highlightedPosition) return;
    const el = document.createElement("div");
    el.className = "report-pulse";
    const marker = new maplibregl.Marker({ element: el, anchor: "center" })
      .setLngLat([highlightedPosition.lng, highlightedPosition.lat])
      .addTo(map);
    highlightMarkerRef.current = marker;
    return () => {
      marker.remove();
      highlightMarkerRef.current = null;
    };
  }, [highlightedPosition]);

  return (
    <div className="map-stage relative h-full w-full">
      <div ref={containerRef} className="maplibre-map h-full w-full" />
      <div
        className={`map-control-panel${driving ? " is-driving" : ""}`}
        aria-label={mapLabels.mapControls}
      >
        <div className="map-zoom-group">
          <button
            type="button"
            className="map-control-button"
            aria-label={mapLabels.zoomIn}
            title={mapLabels.zoomIn}
            onClick={() => mapRef.current?.zoomIn()}
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
          <div className="map-control-divider" />
          <button
            type="button"
            className="map-control-button"
            aria-label={mapLabels.zoomOut}
            title={mapLabels.zoomOut}
            onClick={() => mapRef.current?.zoomOut()}
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M5 12h14" />
            </svg>
          </button>
        </div>
        <div className="map-location-group">
          <button
            type="button"
            className="map-control-button"
            aria-label={mapLabels.centerLocation}
            title={mapLabels.centerLocation}
            onClick={() => {
              if (!userLocation) {
                onLocateRequest?.();
                return;
              }
              if (driving) {
                isFollowingRef.current = true;
                followUser();
                return;
              }
              mapRef.current?.flyTo({
                center: [userLocation.lng, userLocation.lat],
                zoom: USER_LOCATION_ZOOM,
              });
            }}
          >
            <svg
              aria-hidden="true"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            >
              <path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
});
