import { memo, useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, MapMouseEvent } from "maplibre-gl";
import type { FeatureCollection } from "geojson";
import type { ReportDto, RouteOptionDto } from "@road-safety-map/shared";
import type { ReportBounds } from "../api/reports";

const TUNIS_CENTER: [number, number] = [10.1815, 36.8065];
const DEFAULT_ZOOM = 12;
const USER_LOCATION_ZOOM = 14;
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
const STYLE_URL = MAPTILER_KEY
  ? `https://api.maptiler.com/maps/streets-v2/style.json?key=${MAPTILER_KEY}`
  : "https://tiles.openfreemap.org/styles/liberty";
const LABEL_FONT = "Noto Sans Bold";

const routeColors: Record<RouteOptionDto["riskLabel"], string> = {
  low: "#16a34a",
  moderate: "#f59e0b",
  high: "#dc2626",
};

function markerColor(report: ReportDto): string {
  if (report.status === "resolved") return "#22c55e";
  if (report.severity === "blocked") return "#111827";
  if (report.severity === "dangerous") return "#dc2626";
  if (report.severity === "caution") return "#facc15";
  return "#16a34a";
}

interface MapViewProps {
  reports: ReportDto[];
  userLocation?: { lat: number; lng: number } | null;
  draftLocation?: { lat: number; lng: number } | null;
  onDraftLocationChange?: (location: { lat: number; lng: number }) => void;
  onMapClick?: (location: { lat: number; lng: number }) => void;
  searchLocation?: { lat: number; lng: number } | null;
  selectionPulse?: number;
  onReportSelect?: (report: ReportDto) => void;
  onBoundsChange?: (bounds: ReportBounds) => void;
  routes?: RouteOptionDto[] | null;
  selectedRouteIndex?: number;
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
      "line-color": "#64748b",
      "line-width": 4,
      "line-opacity": 0.6,
    },
  });

  map.addSource("route-selected", { type: "geojson", data: EMPTY_COLLECTION });
  map.addLayer({
    id: "route-selected-casing",
    type: "line",
    source: "route-selected",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": "#ffffff",
      "line-width": 9,
      "line-opacity": 0.9,
    },
  });
  map.addLayer({
    id: "route-selected-line",
    type: "line",
    source: "route-selected",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": ["get", "color"],
      "line-width": 5,
    },
  });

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
      "circle-radius": ["step", ["get", "point_count"], 14, 10, 18, 50, 22],
      "circle-stroke-width": 2,
      "circle-stroke-color": "#ffffff",
      "circle-opacity": 0.92,
    },
  });
  map.addLayer({
    id: "reports-cluster-count",
    type: "symbol",
    source: "reports",
    filter: ["has", "point_count"],
    layout: {
      "text-field": ["get", "point_count_abbreviated"],
      "text-font": [LABEL_FONT],
      "text-size": 12,
    },
    paint: { "text-color": "#ffffff" },
  });
  map.addLayer({
    id: "reports-points",
    type: "circle",
    source: "reports",
    filter: ["!", ["has", "point_count"]],
    paint: {
      "circle-color": ["get", "color"],
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 6, 16, 10],
      "circle-stroke-width": 2,
      "circle-stroke-color": "#ffffff",
      "circle-opacity": 0.95,
    },
  });
}

export default memo(function MapView({
  reports,
  userLocation,
  draftLocation,
  onDraftLocationChange,
  onMapClick,
  searchLocation,
  selectionPulse = 0,
  onReportSelect,
  onBoundsChange,
  routes,
  selectedRouteIndex = 0,
  mapLabels,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const callbacksRef = useRef({
    onMapClick,
    onReportSelect,
    onDraftLocationChange,
    onBoundsChange,
  });
  callbacksRef.current = {
    onMapClick,
    onReportSelect,
    onDraftLocationChange,
    onBoundsChange,
  };
  const reportsByIdRef = useRef(new Map<string, ReportDto>());
  reportsByIdRef.current = new Map(reports.map((report) => [report.id, report]));
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const draftMarkerRef = useRef<maplibregl.Marker | null>(null);
  const endpointMarkersRef = useRef<maplibregl.Marker[]>([]);

  const routeIndex =
    routes && routes[selectedRouteIndex] ? selectedRouteIndex : 0;
  const selectedRoute = routes?.[routeIndex] ?? null;

  // Create the map once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = new maplibregl.Map({
      container,
      style: STYLE_URL,
      center: TUNIS_CENTER,
      zoom: DEFAULT_ZOOM,
      maxBounds: TUNISIA_MAX_BOUNDS,
      minZoom: 5,
      maxZoom: 18,
      renderWorldCopies: false,
      // Keep the last frame in the WebGL buffer. Some browsers and GPUs show
      // transparent patches (the container background) when the buffer is
      // cleared between frames or after a resize.
      canvasContextAttributes: { preserveDrawingBuffer: true },
      attributionControl: { compact: true },
    });
    mapRef.current = map;

    let moveTimeout: number | undefined;

    const emitBounds = () => {
      const bounds = map.getBounds();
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
      if (!map.getLayer("reports-points")) return;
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
        layers: ["reports-points"],
      })[0];
      const reportId = reportFeature?.properties?.id;
      if (typeof reportId === "string") {
        const report = reportsByIdRef.current.get(reportId);
        if (report) {
          callbacksRef.current.onReportSelect?.(report);
          return;
        }
      }
      callbacksRef.current.onMapClick?.({
        lat: event.lngLat.lat,
        lng: event.lngLat.lng,
      });
    };

    map.on("load", () => {
      addMapLayers(map);
      for (const layer of [
        "reports-clusters",
        "reports-cluster-count",
        "reports-points",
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
    map.on("click", handleClick);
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
      draftMarkerRef.current = null;
      endpointMarkersRef.current = [];
      setMapReady(false);
    };
  }, []);

  // Reports → clustered GeoJSON source.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const source = map.getSource("reports") as GeoJSONSource | undefined;
    if (!source) return;
    const features = reports.map((report) => ({
      type: "Feature" as const,
      properties: { id: report.id, color: markerColor(report) },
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
      | GeoJSONSource
      | undefined;
    const altSource = map.getSource("route-alternatives") as
      | GeoJSONSource
      | undefined;
    if (!selectedSource || !altSource) return;

    const toLineFeature = (route: RouteOptionDto) => ({
      type: "Feature" as const,
      properties: { color: routeColors[route.riskLabel] },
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
        addEndpoint("A", "#0f283c", [start[1], start[0]]);
        addEndpoint("B", "#03ab82", [end[1], end[0]]);
      }
    }
  }, [routes, routeIndex, selectedRoute, mapReady]);

  // Fit the map to the selected route.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !routes || routes.length === 0) return;
    const route = routes[routeIndex] ?? routes[0];
    if (!route || route.geometry.length === 0) return;
    let south = Number.POSITIVE_INFINITY;
    let north = Number.NEGATIVE_INFINITY;
    let west = Number.POSITIVE_INFINITY;
    let east = Number.NEGATIVE_INFINITY;
    for (const [lat, lng] of route.geometry) {
      south = Math.min(south, lat);
      north = Math.max(north, lat);
      west = Math.min(west, lng);
      east = Math.max(east, lng);
    }
    map.fitBounds(
      [
        [west, south],
        [east, north],
      ],
      {
        padding: { top: 170, bottom: 300, left: 48, right: 48 },
        maxZoom: 15,
        duration: 600,
      },
    );
  }, [routes, routeIndex, mapReady]);

  // Search result pans the map.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !searchLocation) return;
    map.easeTo({
      center: [searchLocation.lng, searchLocation.lat],
      duration: 800,
    });
  }, [searchLocation, mapReady]);

  // User location jumps the map and shows a blue dot.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !userLocation) return;
    map.jumpTo({
      center: [userLocation.lng, userLocation.lat],
      zoom: USER_LOCATION_ZOOM,
    });
    if (!userMarkerRef.current) {
      const element = document.createElement("div");
      element.className = "t3adi-user-dot";
      userMarkerRef.current = new maplibregl.Marker({ element })
        .setLngLat([userLocation.lng, userLocation.lat])
        .addTo(map);
    } else {
      userMarkerRef.current.setLngLat([userLocation.lng, userLocation.lat]);
    }
  }, [userLocation, mapReady]);

  // Draft location pin (draggable).
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (!draftLocation) {
      draftMarkerRef.current?.remove();
      draftMarkerRef.current = null;
      return;
    }
    if (!draftMarkerRef.current) {
      const element = document.createElement("div");
      element.className = "t3adi-pin-wrapper";
      element.innerHTML =
        '<span class="t3adi-pin selected-pin" style="--pin-color:#2563eb"><span class="t3adi-pin-core"></span></span>';
      const marker = new maplibregl.Marker({
        element,
        draggable: true,
        anchor: "bottom",
      })
        .setLngLat([draftLocation.lng, draftLocation.lat])
        .addTo(map);
      marker.on("dragend", () => {
        const lngLat = marker.getLngLat();
        callbacksRef.current.onDraftLocationChange?.({
          lat: lngLat.lat,
          lng: lngLat.lng,
        });
      });
      draftMarkerRef.current = marker;
    } else {
      draftMarkerRef.current.setLngLat([
        draftLocation.lng,
        draftLocation.lat,
      ]);
    }
  }, [draftLocation, mapReady]);

  // Replay the drop animation when a new location is chosen.
  useEffect(() => {
    if (!selectionPulse) return;
    const element = draftMarkerRef.current?.getElement();
    const pin = element?.querySelector<HTMLElement>(".t3adi-pin");
    if (!pin) return;
    pin.classList.remove("selected-pin");
    void pin.offsetWidth;
    pin.classList.add("selected-pin");
  }, [selectionPulse]);

  return (
    <div className="map-stage relative h-full w-full">
      <div ref={containerRef} className="maplibre-map h-full w-full" />
      <div className="map-control-panel" aria-label={mapLabels.mapControls}>
        <button
          type="button"
          className="map-control-button"
          aria-label={mapLabels.zoomIn}
          title={mapLabels.zoomIn}
          onClick={() => mapRef.current?.zoomIn()}
        >
          <span aria-hidden="true">+</span>
        </button>
        <button
          type="button"
          className="map-control-button"
          aria-label={mapLabels.zoomOut}
          title={mapLabels.zoomOut}
          onClick={() => mapRef.current?.zoomOut()}
        >
          <span aria-hidden="true">−</span>
        </button>
        <button
          type="button"
          className="map-control-button map-control-location"
          aria-label={mapLabels.centerLocation}
          title={mapLabels.centerLocation}
          disabled={!userLocation}
          onClick={() => {
            if (!userLocation) return;
            mapRef.current?.flyTo({
              center: [userLocation.lng, userLocation.lat],
              zoom: USER_LOCATION_ZOOM,
            });
          }}
        >
          <span aria-hidden="true">⌖</span>
        </button>
      </div>
    </div>
  );
});
