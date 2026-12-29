"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TransformComponent, TransformWrapper } from "react-zoom-pan-pinch";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Crosshair,
  Expand,
  Eye,
  EyeOff,
  MapPin,
  Minimize2,
  Minus,
  Moon,
  Navigation,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Route,
  Siren,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { UI_STRINGS, type UiLang } from "@/lib/i18n";
import {
  getFullLocationName,
  translateEtaLabel,
  translateLocationLabel,
  translatePresetText,
  translateRoadName,
} from "@/lib/locationNames";

function estimateSvgTextWidth(text: string, asciiUnit = 5.7, cjkUnit = 9.4): number {
  let total = 0;
  for (const ch of text) {
    total += /[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? cjkUnit : asciiUnit;
  }
  return total;
}
import { formatSiteMetrics, polylineDistance } from "@/lib/routing";
import type {
  AnyPointRoute,
  AppMode,
  EditorTool,
  EmergencyAlert,
  MapNode,
  RecommendedRoute,
  ResolvedSafetyRoute,
  RoadBlockPin,
  RoadEdge,
  RoadStatus,
  RoutePoint,
  SiteLayout,
} from "@/types/database";

interface SiteMapProps {
  layout: SiteLayout;
  nodes: MapNode[];
  edges: RoadEdge[];
  blockPins: RoadBlockPin[];
  customAltRoutes: RecommendedRoute[];
  emergencyAlerts: EmergencyAlert[];
  activeEmergencyId: string | null;
  canTriggerEmergency: boolean;
  mode: AppMode;
  selectedZoneId: string | null;
  customTargetPoint: { x: number; y: number; label: string } | null;
  anyPointRoute: AnyPointRoute | null;
  safetyRoute: ResolvedSafetyRoute | null;
  activeRouteDisplay: "safety" | "auto";
  selectedEdgeId: string | null;
  isPickingAlternate: boolean;
  draftAlternateEdgeIds: string[];
  isPickingAnyDestination: boolean;
  isTriggeringEmergency: boolean;
  pendingEmergencyPoint: {
    x: number;
    y: number;
    locationName: string;
  } | null;
  isDroppingBlockPin: boolean;
  pendingBlockPoint: {
    x: number;
    y: number;
    roadName: string;
    snapped: boolean;
  } | null;
  isDrawingAltRoute: boolean;
  draftAltWaypoints: RoutePoint[];
  editorTool: EditorTool;
  connectFromNodeId: string | null;
  onSelectZone: (nodeId: string) => void;
  onSelectEdge: (edge: RoadEdge) => void;
  onToggleDraftAlternateEdge: (edge: RoadEdge) => void;
  onTogglePickAnyDestination: () => void;
  onMapPickDestination: (xPercent: number, yPercent: number) => void;
  onToggleTriggerEmergency: () => void;
  onMapTriggerEmergency: (xPercent: number, yPercent: number) => void;
  onFocusEmergency: (alert: EmergencyAlert) => void;
  onAcknowledgeEmergency: (alertId: string) => void;
  onResolveEmergency: (alertId: string) => void;
  onToggleDropBlockPin: () => void;
  onMapDropBlockPin: (xPercent: number, yPercent: number) => void;
  onDeleteBlockPin: (pinId: string) => void;
  onToggleDrawAltRoute: () => void;
  onMapAddAltWaypoint: (xPercent: number, yPercent: number) => void;
  onDeleteAltRoute: (routeId: string) => void;
  isAddingJunction?: boolean;
  onToggleAddJunction?: () => void;
  onMapAddJunction?: (xPercent: number, yPercent: number) => void;
  onSetJunctionStatus: (node: MapNode, status: RoadStatus, reason: string) => void;
  onMapAddNode: (xPercent: number, yPercent: number) => void;
  onNodeClickAdmin: (node: MapNode) => void;
  onEdgeClickAdmin: (edge: RoadEdge) => void;
  onMoveNode: (nodeId: string, xPercent: number, yPercent: number) => void;
  isImmersiveMap?: boolean;
  isMapFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onOpenMobileMenu?: () => void;
  uiLang?: UiLang;
  uiTheme?: "light" | "dark";
  resolveActorName?: (raw: string | null | undefined, fallback: string) => string;
}

export default function SiteMap({
  layout,
  nodes,
  edges,
  blockPins,
  customAltRoutes,
  emergencyAlerts,
  activeEmergencyId,
  canTriggerEmergency,
  mode,
  selectedZoneId,
  customTargetPoint,
  anyPointRoute,
  safetyRoute,
  activeRouteDisplay,
  selectedEdgeId,
  isPickingAlternate,
  draftAlternateEdgeIds,
  isPickingAnyDestination,
  isTriggeringEmergency,
  pendingEmergencyPoint,
  isDroppingBlockPin,
  pendingBlockPoint,
  isDrawingAltRoute,
  draftAltWaypoints,
  editorTool,
  connectFromNodeId,
  onSelectZone,
  onSelectEdge,
  onToggleDraftAlternateEdge,
  onTogglePickAnyDestination,
  onMapPickDestination,
  onToggleTriggerEmergency,
  onMapTriggerEmergency,
  onFocusEmergency,
  onAcknowledgeEmergency,
  onResolveEmergency,
  onToggleDropBlockPin,
  onMapDropBlockPin,
  onDeleteBlockPin,
  onToggleDrawAltRoute,
  onMapAddAltWaypoint,
  onDeleteAltRoute,
  isAddingJunction = false,
  onToggleAddJunction,
  onMapAddJunction,
  onSetJunctionStatus,
  onMapAddNode,
  onNodeClickAdmin,
  onEdgeClickAdmin,
  onMoveNode,
  isImmersiveMap = false,
  isMapFullscreen = false,
  onToggleFullscreen,
  onOpenMobileMenu,
  uiLang = "en",
  uiTheme = "light",
  resolveActorName,
}: SiteMapProps) {
  const t = UI_STRINGS[uiLang];
  const formatActor = (raw: string | null | undefined, fallback: string) =>
    resolveActorName ? resolveActorName(raw, fallback) : raw?.trim() || fallback;
  const [vbHeight, setVbHeight] = useState<number>(566);
  const [showAllLabels, setShowAllLabels] = useState<boolean>(false);
  const [mapThemeOverride, setMapThemeOverride] = useState<"light" | "dark" | null>(
    null
  );
  useEffect(() => {
    setMapThemeOverride(null);
  }, [uiTheme]);
  const mapTheme: "light" | "dark" = mapThemeOverride ?? uiTheme;
  const toggleMapTheme = useCallback(() => {
    setMapThemeOverride((prev) => {
      const current = prev ?? uiTheme;
      const next = current === "light" ? "dark" : "light";
      return next === uiTheme ? null : next;
    });
  }, [uiTheme]);
  const [clickedNodeId, setClickedNodeId] = useState<string | null>(null);
  const [hoveredNode, setHoveredNode] = useState<MapNode | null>(null);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [inspectedClosedEdge, setInspectedClosedEdge] =
    useState<RoadEdge | null>(null);
  const [inspectedPin, setInspectedPin] = useState<RoadBlockPin | null>(null);
  const [inspectedAltRoute, setInspectedAltRoute] =
    useState<RecommendedRoute | null>(null);
  const [inspectedEmergency, setInspectedEmergency] =
    useState<EmergencyAlert | null>(null);
  const [inspectedJunction, setInspectedJunction] = useState<MapNode | null>(
    null
  );
  const [junctionReason, setJunctionReason] = useState<string>(
    "Junction blocked — crane / excavation work"
  );
  const svgRef = useRef<SVGSVGElement | null>(null);

  const VB_WIDTH = 1000;

  const nodeMap = useMemo(
    () => new Map<string, MapNode>(nodes.map((n) => [n.id, n])),
    [nodes]
  );

  const pinClosedEdgeIds = useMemo(
    () =>
      new Set(
        blockPins
          .filter((p) => p.severity === "closed" && p.nearest_edge_id)
          .map((p) => p.nearest_edge_id as string)
      ),
    [blockPins]
  );

  const pinCautionEdgeIds = useMemo(
    () =>
      new Set(
        blockPins
          .filter((p) => p.severity === "caution" && p.nearest_edge_id)
          .map((p) => p.nearest_edge_id as string)
      ),
    [blockPins]
  );

  const { nodeDegreeMap, closedJunctionIds, cautionJunctionIds } = useMemo(() => {
    const degreeMap = new Map<string, number>();
    for (const edge of edges) {
      degreeMap.set(edge.from_node_id, (degreeMap.get(edge.from_node_id) ?? 0) + 1);
      degreeMap.set(edge.to_node_id, (degreeMap.get(edge.to_node_id) ?? 0) + 1);
    }
    const closedSet = new Set<string>();
    const cautionSet = new Set<string>();
    for (const node of nodes) {
      if (node.node_type !== "intersection") continue;
      const connected = edges.filter(
        (e) => e.from_node_id === node.id || e.to_node_id === node.id
      );
      // Only true T-junctions and 4-way intersections (3+ roads) count as Junction Closures;
      // mid-road 2-edge split points are plain road segments.
      if (connected.length < 3) continue;
      const allClosed = connected.every(
        (e) => e.status === "closed" || pinClosedEdgeIds.has(e.id)
      );
      if (allClosed) {
        closedSet.add(node.id);
      } else if (
        connected.every(
          (e) =>
            e.status === "caution" ||
            e.status === "closed" ||
            pinCautionEdgeIds.has(e.id) ||
            pinClosedEdgeIds.has(e.id)
        )
      ) {
        cautionSet.add(node.id);
      }
    }
    return {
      nodeDegreeMap: degreeMap,
      closedJunctionIds: closedSet,
      cautionJunctionIds: cautionSet,
    };
  }, [nodes, edges, pinClosedEdgeIds, pinCautionEdgeIds]);

  const safetyEdgeSet = useMemo(
    () =>
      new Set(
        safetyRoute && !safetyRoute.hasBlockedEdge ? safetyRoute.edgeIds : []
      ),
    [safetyRoute]
  );

  const draftAltSet = useMemo(
    () => new Set(draftAlternateEdgeIds),
    [draftAlternateEdgeIds]
  );

  const activeAlerts = useMemo(
    () => emergencyAlerts.filter((a) => a.status !== "resolved"),
    [emergencyAlerts]
  );

  const toX = useCallback((xPct: number) => (xPct / 100) * VB_WIDTH, []);
  const toY = useCallback(
    (yPct: number) => (yPct / 100) * vbHeight,
    [vbHeight]
  );

  const clientToPercent = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = Math.min(
      99,
      Math.max(1, ((clientX - rect.left) / rect.width) * 100)
    );
    const y = Math.min(
      99,
      Math.max(1, ((clientY - rect.top) / rect.height) * 100)
    );
    return {
      x: Math.round(x * 100) / 100,
      y: Math.round(y * 100) / 100,
    };
  }, []);

  const clearPopovers = () => {
    setInspectedClosedEdge(null);
    setInspectedPin(null);
    setInspectedAltRoute(null);
    setInspectedEmergency(null);
    setInspectedJunction(null);
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isTriggeringEmergency) {
      const pt = clientToPercent(e.clientX, e.clientY);
      if (pt) onMapTriggerEmergency(pt.x, pt.y);
      return;
    }
    if (isDroppingBlockPin) {
      const pt = clientToPercent(e.clientX, e.clientY);
      if (pt) onMapDropBlockPin(pt.x, pt.y);
      return;
    }
    if (isDrawingAltRoute) {
      const pt = clientToPercent(e.clientX, e.clientY);
      if (pt) onMapAddAltWaypoint(pt.x, pt.y);
      return;
    }
    if (isAddingJunction && onMapAddJunction) {
      const pt = clientToPercent(e.clientX, e.clientY);
      if (pt) onMapAddJunction(pt.x, pt.y);
      return;
    }
    if (isPickingAnyDestination) {
      const pt = clientToPercent(e.clientX, e.clientY);
      if (pt) onMapPickDestination(pt.x, pt.y);
      return;
    }
    if (
      mode === "admin" &&
      (editorTool === "add_intersection" ||
        editorTool === "add_zone" ||
        editorTool === "add_clinic")
    ) {
      const pt = clientToPercent(e.clientX, e.clientY);
      if (pt) onMapAddNode(pt.x, pt.y);
      return;
    }
    setClickedNodeId(null);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingNodeId || mode !== "admin" || editorTool !== "select") return;
    e.stopPropagation();
    const pt = clientToPercent(e.clientX, e.clientY);
    if (pt) onMoveNode(draggingNodeId, pt.x, pt.y);
  };

  const handlePointerUp = () => {
    if (draggingNodeId) setDraggingNodeId(null);
  };

  const handleEdgeInteraction = (edge: RoadEdge, e: React.MouseEvent) => {
    if (isTriggeringEmergency) {
      e.stopPropagation();
      const pt = clientToPercent(e.clientX, e.clientY);
      if (pt) onMapTriggerEmergency(pt.x, pt.y);
      return;
    }
    if (isDroppingBlockPin) {
      e.stopPropagation();
      const pt = clientToPercent(e.clientX, e.clientY);
      if (pt) onMapDropBlockPin(pt.x, pt.y);
      return;
    }
    if (isDrawingAltRoute) {
      e.stopPropagation();
      const pt = clientToPercent(e.clientX, e.clientY);
      if (pt) onMapAddAltWaypoint(pt.x, pt.y);
      return;
    }
    if (isPickingAnyDestination) {
      e.stopPropagation();
      const pt = clientToPercent(e.clientX, e.clientY);
      if (pt) onMapPickDestination(pt.x, pt.y);
      return;
    }

    e.stopPropagation();
    if (mode === "admin") {
      onEdgeClickAdmin(edge);
      return;
    }
    if (mode === "safety") {
      if (isPickingAlternate) {
        if (edge.status !== "closed" && !pinClosedEdgeIds.has(edge.id)) {
          onToggleDraftAlternateEdge(edge);
        }
      } else {
        onSelectEdge(edge);
      }
      return;
    }
    if (
      edge.status === "closed" ||
      edge.status === "caution" ||
      Boolean(edge.updated_by_email)
    ) {
      clearPopovers();
      setInspectedClosedEdge(edge);
    }
  };

  const handleNodeInteraction = (node: MapNode, e: React.MouseEvent) => {
    if (isTriggeringEmergency) {
      e.stopPropagation();
      onMapTriggerEmergency(node.x_percent, node.y_percent);
      return;
    }
    if (isDroppingBlockPin) {
      e.stopPropagation();
      onMapDropBlockPin(node.x_percent, node.y_percent);
      return;
    }
    if (isDrawingAltRoute) {
      e.stopPropagation();
      onMapAddAltWaypoint(node.x_percent, node.y_percent);
      return;
    }
    if (isPickingAnyDestination) {
      e.stopPropagation();
      if (node.node_type === "zone") {
        onSelectZone(node.id);
      } else {
        onMapPickDestination(node.x_percent, node.y_percent);
      }
      return;
    }

    e.stopPropagation();
    setClickedNodeId(node.id);
    if (mode === "admin") {
      onNodeClickAdmin(node);
      return;
    }
    if (
      mode === "safety" &&
      node.node_type === "intersection" &&
      (nodeDegreeMap.get(node.id) ?? 0) >= 3
    ) {
      clearPopovers();
      setInspectedJunction(node);
      return;
    }
    if (
      mode === "medical" &&
      node.node_type === "intersection" &&
      closedJunctionIds.has(node.id)
    ) {
      clearPopovers();
      setInspectedJunction(node);
      return;
    }
    if (node.node_type === "zone" || node.node_type === "intersection") {
      onSelectZone(node.id);
    }
  };

  const hasSafetyVisual =
    safetyEdgeSet.size > 0 || (safetyRoute?.waypoints?.length ?? 0) >= 2;

  const showSafetyPrimary =
    mode === "medical" &&
    !customTargetPoint &&
    !activeEmergencyId &&
    safetyEdgeSet.size > 0 &&
    (activeRouteDisplay === "safety" || !anyPointRoute?.found);

  const showAutoPrimary =
    mode === "medical" &&
    Boolean(anyPointRoute?.found) &&
    (Boolean(customTargetPoint) ||
      Boolean(activeEmergencyId) ||
      activeRouteDisplay === "auto" ||
      !hasSafetyVisual);

  const hasOffRoadLeg = Boolean(
    mode === "medical" &&
      anyPointRoute?.found &&
      anyPointRoute.offRoadDistance > 0.5
  );

  const isCrosshairMode =
    isTriggeringEmergency ||
    isDroppingBlockPin ||
    isDrawingAltRoute ||
    isAddingJunction ||
    isPickingAnyDestination ||
    (mode === "admin" &&
      (editorTool === "add_intersection" ||
        editorTool === "add_zone" ||
        editorTool === "add_clinic"));

  return (
    <div
      className={`relative w-full h-full overflow-hidden select-none touch-none transition-colors duration-300 ${
        mapTheme === "dark" ? "bg-[#060f24]" : "bg-[#edf3fb]"
      }`}
    >
      <TransformWrapper
        initialScale={1}
        minScale={0.75}
        maxScale={5}
        centerOnInit
        wheel={{ step: 0.14 }}
        pinch={{ step: 5 }}
        doubleClick={{
          disabled:
            mode === "admin" ||
            isTriggeringEmergency ||
            isDroppingBlockPin ||
            isDrawingAltRoute ||
            isPickingAnyDestination,
        }}
        panning={{
          disabled: Boolean(draggingNodeId),
          velocityDisabled: false,
        }}
      >
        {({ zoomIn, zoomOut, resetTransform }) => (
          <>
            {/* UNIVERSAL QUICK-ACTION TOOLBAR (COMMAND CENTER PILLS — LANDSCAPE & FULLSCREEN READY) */}
            <div className="absolute top-2 left-2 right-14 sm:top-3 sm:left-3 sm:right-16 z-20 flex flex-wrap items-center gap-1.5 sm:gap-2 pointer-events-none">
              {isImmersiveMap && onOpenMobileMenu && (
                <button
                  type="button"
                  onClick={() => {
                    clearPopovers();
                    onOpenMobileMenu();
                  }}
                  className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl text-[11px] sm:text-xs font-extrabold backdrop-blur-md border bg-[#07132c]/95 hover:bg-[#0d2149] border-sky-400/60 text-sky-100 hover:text-white shadow-lg transition cursor-pointer"
                  title={t.controlsTitle}
                >
                  <PanelLeftOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-sky-300" />
                  <span>{t.menu}</span>
                </button>
              )}

              {canTriggerEmergency && (
                <button
                  type="button"
                  onClick={() => {
                    clearPopovers();
                    onToggleTriggerEmergency();
                  }}
                  className={`pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-full text-[11px] sm:text-xs font-extrabold backdrop-blur-md border transition cursor-pointer ${
                    isTriggeringEmergency
                      ? "bg-rose-600 border-white text-white ring-2 ring-rose-300 animate-pulse shadow-[0_6px_22px_rgba(244,63,94,0.65)]"
                      : "bg-gradient-to-r from-[#ff2d55] via-[#e11d48] to-[#dc2626] hover:brightness-110 border-white/40 text-white shadow-[0_6px_18px_rgba(225,29,72,0.42)]"
                  }`}
                >
                  <Siren className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>{isTriggeringEmergency ? t.cancelEmergency : t.emergencyAlarm}</span>
                </button>
              )}

              {mode === "medical" && (
                <button
                  type="button"
                  onClick={() => {
                    clearPopovers();
                    onTogglePickAnyDestination();
                  }}
                  className={`pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-full text-[11px] sm:text-xs font-extrabold backdrop-blur-md border transition cursor-pointer ${
                    isPickingAnyDestination
                      ? "bg-blue-600 border-sky-200 text-white ring-2 ring-sky-300/70 shadow-[0_6px_18px_rgba(37,99,235,0.45)]"
                      : "bg-gradient-to-r from-[#2563eb] to-[#0284c7] hover:brightness-110 border-white/35 text-white shadow-[0_6px_16px_rgba(37,99,235,0.35)]"
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                  <span>{isPickingAnyDestination ? t.cancelPin : t.goAnywhere}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  clearPopovers();
                  onToggleDropBlockPin();
                }}
                className={`pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-full text-[11px] sm:text-xs font-extrabold backdrop-blur-md border transition cursor-pointer ${
                  isDroppingBlockPin
                    ? "bg-gradient-to-r from-red-600 to-rose-700 border-white text-white ring-2 ring-red-400/70 shadow-[0_6px_18px_rgba(220,38,38,0.48)]"
                    : "bg-[#0f1f42]/95 hover:bg-[#192f61] border-red-400/50 text-white shadow-[0_6px_16px_rgba(15,23,42,0.28)]"
                }`}
              >
                <Ban className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-rose-400" />
                <span>{isDroppingBlockPin ? t.cancelClosure : t.roadClosure}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  clearPopovers();
                  onToggleDrawAltRoute();
                }}
                className={`pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-full text-[11px] sm:text-xs font-extrabold backdrop-blur-md border transition cursor-pointer ${
                  isDrawingAltRoute
                    ? "bg-gradient-to-r from-emerald-500 to-teal-600 border-white text-white ring-2 ring-emerald-300/70 shadow-[0_6px_18px_rgba(16,185,129,0.5)]"
                    : "bg-gradient-to-r from-[#059669] to-[#047857] hover:brightness-110 border-emerald-300/45 text-white shadow-[0_6px_16px_rgba(5,150,105,0.34)]"
                }`}
              >
                <Route className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-emerald-100" />
                <span>{isDrawingAltRoute ? t.cancelAlt : t.altRoute}</span>
              </button>

              {onToggleAddJunction && (
                <button
                  type="button"
                  onClick={() => {
                    clearPopovers();
                    onToggleAddJunction();
                  }}
                  className={`pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 sm:px-4 sm:py-2 rounded-full text-[11px] sm:text-xs font-extrabold backdrop-blur-md border transition cursor-pointer ${
                    isAddingJunction
                      ? "bg-purple-600 border-white text-white ring-2 ring-purple-300/80 animate-pulse shadow-[0_6px_18px_rgba(147,51,234,0.5)]"
                      : "bg-gradient-to-r from-[#6d28d9] to-[#7c3aed] hover:brightness-110 border-purple-300/45 text-white shadow-[0_6px_16px_rgba(109,40,217,0.34)]"
                  }`}
                >
                  <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-purple-100" />
                  <span>{isAddingJunction ? t.cancelJunction : t.addJunction}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setShowAllLabels((v) => !v)}
                className={`pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-bold backdrop-blur-md border transition cursor-pointer ${
                  showAllLabels
                    ? "bg-gradient-to-r from-indigo-600 to-blue-600 border-sky-200/70 text-white shadow-[0_6px_16px_rgba(79,70,229,0.35)]"
                    : "bg-[#0f1f42]/92 hover:bg-[#192f61] border-sky-400/35 text-slate-100 shadow-[0_6px_16px_rgba(15,23,42,0.25)]"
                }`}
                title={showAllLabels ? t.hideNames : t.showNames}
              >
                {showAllLabels ? (
                  <EyeOff className="w-3.5 h-3.5 shrink-0 text-sky-200" />
                ) : (
                  <Eye className="w-3.5 h-3.5 shrink-0 text-sky-300" />
                )}
                <span>{showAllLabels ? t.hideNames : t.showNames}</span>
              </button>

              <button
                type="button"
                onClick={toggleMapTheme}
                className={`pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-full text-[11px] sm:text-xs font-extrabold backdrop-blur-md border transition cursor-pointer ${
                  mapTheme === "dark"
                    ? "bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 border-amber-200/80 text-slate-950 shadow-[0_6px_16px_rgba(245,158,11,0.38)]"
                    : "bg-gradient-to-r from-slate-900 to-indigo-950 hover:from-slate-800 hover:to-indigo-900 border-indigo-300/45 text-white shadow-[0_6px_16px_rgba(15,23,42,0.32)]"
                }`}
                title={mapTheme === "dark" ? t.switchMapToLight : t.switchMapToDark}
              >
                {mapTheme === "dark" ? (
                  <Sun className="w-3.5 h-3.5 shrink-0 text-slate-950" />
                ) : (
                  <Moon className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                )}
                <span>{mapTheme === "dark" ? t.lightMap : t.darkMap}</span>
              </button>
            </div>

            {/* Subtle Tactical Compass Rose (Decorative) */}
            <div
              className="hidden md:flex pointer-events-none absolute top-16 left-3.5 z-10 w-12 h-12 rounded-full bg-[#061026]/80 border border-sky-400/35 backdrop-blur-sm items-center justify-center shadow-lg"
              aria-hidden="true"
            >
              <svg viewBox="0 0 48 48" className="w-11 h-11">
                <circle cx="24" cy="24" r="16" fill="none" stroke="rgba(125,211,252,0.28)" strokeWidth="1" />
                <polygon points="24,6 27.2,24 24,21 20.8,24" fill="#ef4444" />
                <polygon points="24,42 27.2,24 24,27 20.8,24" fill="#cbd5e1" />
                <circle cx="24" cy="24" r="2.2" fill="#ffffff" />
                <text x="24" y="13" textAnchor="middle" fill="#f8fafc" fontSize="6.5" fontWeight="bold">N</text>
                <text x="24" y="40.5" textAnchor="middle" fill="#94a3b8" fontSize="5.5" fontWeight="bold">S</text>
                <text x="9.5" y="26" textAnchor="middle" fill="#94a3b8" fontSize="5.5" fontWeight="bold">W</text>
                <text x="38.5" y="26" textAnchor="middle" fill="#94a3b8" fontSize="5.5" fontWeight="bold">E</text>
              </svg>
            </div>

            {/* ACTIVE TOOL INSTRUCTION BANNER */}
            {(isTriggeringEmergency ||
              isDroppingBlockPin ||
              isDrawingAltRoute ||
              isAddingJunction ||
              isPickingAnyDestination) && (
              <div
                className={`absolute top-14 left-3 right-16 sm:right-auto z-20 px-3 py-2 rounded-xl border text-xs font-semibold shadow-xl backdrop-blur flex items-center gap-2 ${
                  isTriggeringEmergency
                    ? "bg-rose-950/95 border-rose-400 text-rose-100"
                    : isDroppingBlockPin
                    ? "bg-red-950/95 border-red-500/60 text-red-100"
                    : isDrawingAltRoute
                    ? "bg-emerald-950/95 border-emerald-500/60 text-emerald-100"
                    : isAddingJunction
                    ? "bg-purple-950/95 border-purple-400/70 text-purple-100"
                    : "bg-sky-950/95 border-sky-500/60 text-sky-100"
                }`}
              >
                <Crosshair className="w-4 h-4 shrink-0 animate-pulse" />
                <span>
                  {isTriggeringEmergency
                    ? t.bannerEmergency
                    : isDroppingBlockPin
                    ? t.bannerRoadblock
                    : isDrawingAltRoute
                    ? `${t.bannerAltRoutePrefix} (${draftAltWaypoints.length} ${t.pts}).`
                    : isAddingJunction
                    ? t.bannerAddJunction
                    : t.bannerGoAnywhere}
                </span>
              </div>
            )}

            {/* Floating Fullscreen / Zoom / Reset Controls */}
            <div
              className={`absolute top-2 right-2 sm:top-3 sm:right-3 z-20 flex flex-col gap-1.5 p-1.5 rounded-2xl backdrop-blur-md transition-colors ${
                mapTheme === "light"
                  ? "bg-white/90 border border-sky-200/90 shadow-[0_8px_24px_rgba(30,64,175,0.14)]"
                  : "bg-[#061026]/80 border border-sky-400/25 shadow-lg"
              }`}
            >
              {onToggleFullscreen && (
                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center shadow-sm cursor-pointer transition ${
                    isMapFullscreen
                      ? "bg-sky-600 hover:bg-sky-500 border-sky-300 text-white"
                      : mapTheme === "light"
                      ? "bg-[#1d4ed8] hover:bg-[#1e40af] border-blue-400/40 text-white"
                      : "bg-[#07132c]/95 hover:bg-[#0d2149] border-sky-400/55 text-sky-200 hover:text-white"
                  }`}
                  title={isMapFullscreen ? t.exitFullscreen : t.enterFullscreen}
                  aria-label={isMapFullscreen ? t.exitFullscreen : t.enterFullscreen}
                >
                  {isMapFullscreen ? (
                    <Minimize2 className="w-4 h-4" />
                  ) : (
                    <Expand className="w-4 h-4" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => zoomIn()}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center shadow-sm cursor-pointer transition ${
                  mapTheme === "light"
                    ? "bg-[#1d4ed8] hover:bg-[#1e40af] border-blue-400/40 text-white"
                    : "bg-[#07132c]/90 hover:bg-[#0d2149] border-sky-400/35 text-sky-100 hover:text-white"
                }`}
                title={t.zoomIn}
                aria-label={t.zoomIn}
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => zoomOut()}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center shadow-sm cursor-pointer transition ${
                  mapTheme === "light"
                    ? "bg-[#1d4ed8] hover:bg-[#1e40af] border-blue-400/40 text-white"
                    : "bg-[#07132c]/90 hover:bg-[#0d2149] border-sky-400/35 text-sky-100 hover:text-white"
                }`}
                title={t.zoomOut}
                aria-label={t.zoomOut}
              >
                <Minus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => resetTransform()}
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-xl border flex items-center justify-center shadow-sm cursor-pointer transition ${
                  mapTheme === "light"
                    ? "bg-[#1d4ed8] hover:bg-[#1e40af] border-blue-400/40 text-white"
                    : "bg-[#07132c]/90 hover:bg-[#0d2149] border-sky-400/35 text-sky-100 hover:text-white"
                }`}
                title={t.resetZoom}
                aria-label={t.resetZoom}
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            {/* Interactive Map Legend */}
            <div
              className={`hidden sm:flex flex-wrap absolute bottom-3 left-3 z-20 items-center gap-3 px-4 py-2 rounded-full text-[11px] font-semibold backdrop-blur-md transition-colors duration-200 ${
                mapTheme === "light"
                  ? "bg-white/90 border border-sky-200/90 text-slate-700 shadow-[0_8px_24px_rgba(15,23,42,0.12)]"
                  : "bg-[#061026]/90 border border-sky-400/30 text-slate-200 shadow-[0_6px_24px_rgba(2,6,23,0.75)]"
              }`}
            >
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                {t.emergency}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-1 rounded-full bg-sky-500" />
                {t.legendOpenRoute}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-0.5 border-t-2 border-dashed border-amber-400" />
                {t.legendFootApproach}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-1 rounded-full bg-emerald-400" />
                {t.legendAltRoute}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-red-600 border border-white inline-flex items-center justify-center text-[8px] font-black text-white leading-none">
                  —
                </span>
                {t.legendRoadClosure}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rotate-45 rounded-[2px] bg-rose-900 border border-yellow-300 inline-block" />
                {t.legendJunctionClosure}
              </span>
              {mode === "safety" && (
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rotate-45 rounded-[2px] bg-indigo-950 border border-purple-400 inline-block" />
                  {t.legendOpenJunction}
                </span>
              )}
            </div>

            {/* Emergency Alert Detail Popover */}
            {inspectedEmergency && (
              <div className="absolute top-14 left-2 right-14 sm:top-16 sm:left-3 sm:right-auto sm:max-w-sm max-h-[calc(100dvh-70px)] overflow-y-auto z-30 rounded-2xl bg-rose-950/95 border-2 border-rose-400 p-3 shadow-2xl backdrop-blur space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Siren className="w-4 h-4 shrink-0 text-rose-300 animate-pulse" />
                    <span className="text-xs font-extrabold uppercase tracking-wider text-white">
                      {t.liveEmergencyAlarmUpper}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedEmergency(null)}
                    className="p-1 rounded-md text-rose-200 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div>
                  <p className="text-xs font-bold text-white">
                    {translateLocationLabel(inspectedEmergency.location_name, uiLang)}
                  </p>
                  <p className="text-xs font-semibold text-rose-200 mt-0.5">
                    {translatePresetText(inspectedEmergency.emergency_type, uiLang)}
                  </p>
                  {inspectedEmergency.note && (
                    <p className="text-xs text-rose-100/90 mt-1">
                      {inspectedEmergency.note}
                    </p>
                  )}
                </div>
                <p className="text-[11px] text-rose-200/80">
                  {t.triggeredBy}{" "}
                  <span className="font-semibold text-white">
                    {formatActor(inspectedEmergency.created_by_email, t.safetyTeamFallback)}
                  </span>{" "}
                  •{" "}
                  {new Date(inspectedEmergency.created_at).toLocaleTimeString(
                    [],
                    { hour: "2-digit", minute: "2-digit" }
                  )}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onFocusEmergency(inspectedEmergency);
                      setInspectedEmergency(null);
                    }}
                    className="flex-1 py-2 px-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    {t.routeHere}
                  </button>
                  {inspectedEmergency.status === "active" && (
                    <button
                      type="button"
                      onClick={() => {
                        onAcknowledgeEmergency(inspectedEmergency.id);
                        setInspectedEmergency(null);
                      }}
                      className="flex-1 py-2 px-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t.acknowledge}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onResolveEmergency(inspectedEmergency.id);
                      setInspectedEmergency(null);
                    }}
                    className="w-full py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {t.resolveClearAlarm}
                  </button>
                </div>
              </div>
            )}

            {/* Closed Road Detail Popover */}
            {inspectedClosedEdge && (
              <div
                className={`absolute top-14 left-2 right-14 sm:top-16 sm:left-3 sm:right-auto sm:max-w-sm max-h-[calc(100dvh-70px)] overflow-y-auto z-30 rounded-2xl bg-slate-900/95 border p-3 shadow-2xl backdrop-blur ${
                  inspectedClosedEdge.status === "closed"
                    ? "border-red-500/50"
                    : inspectedClosedEdge.status === "caution"
                    ? "border-amber-500/50"
                    : "border-emerald-500/50"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <span
                      className={`inline-block text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                        inspectedClosedEdge.status === "closed"
                          ? "bg-red-600/30 text-red-200 border border-red-500/50"
                          : inspectedClosedEdge.status === "caution"
                          ? "bg-amber-500/20 text-amber-200 border border-amber-500/50"
                          : "bg-emerald-600/25 text-emerald-200 border border-emerald-500/50"
                      }`}
                    >
                      {inspectedClosedEdge.status === "closed"
                        ? t.roadSegmentClosure
                        : inspectedClosedEdge.status === "caution"
                        ? t.roadSegmentCaution
                        : t.roadSegmentReopened}
                    </span>
                    <div className="flex items-center gap-2 pt-0.5">
                      <AlertTriangle
                        className={`w-4 h-4 shrink-0 ${
                          inspectedClosedEdge.status === "closed"
                            ? "text-red-400"
                            : inspectedClosedEdge.status === "caution"
                            ? "text-amber-400"
                            : "text-emerald-400"
                        }`}
                      />
                      <span className="text-xs font-bold uppercase tracking-wider text-white">
                        {translateRoadName(inspectedClosedEdge.road_name, uiLang)}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedClosedEdge(null)}
                    className="p-1 rounded-md text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {inspectedClosedEdge.status !== "open" && (
                  <p className="text-xs text-slate-200 mt-1.5">
                    {inspectedClosedEdge.reason
                      ? translatePresetText(inspectedClosedEdge.reason, uiLang)
                      : t.noReasonSpecified}
                  </p>
                )}
                <p className="text-[11px] text-slate-400 mt-2">
                  {inspectedClosedEdge.status === "closed"
                    ? t.closedBy
                    : inspectedClosedEdge.status === "caution"
                    ? t.cautionBy
                    : t.reopenedBy}{" "}
                  <span className="text-slate-200 font-semibold">
                    {formatActor(
                      inspectedClosedEdge.updated_by_email,
                      t.safetyTeamFallback
                    )}
                  </span>{" "}
                  •{" "}
                  {new Date(inspectedClosedEdge.updated_at).toLocaleTimeString(
                    [],
                    { hour: "2-digit", minute: "2-digit" }
                  )}
                </p>
              </div>
            )}

            {/* Main Junction Closure / Reopen Popover */}
            {inspectedJunction && (() => {
              const connectedEdges = edges.filter(
                (e) =>
                  e.from_node_id === inspectedJunction.id ||
                  e.to_node_id === inspectedJunction.id
              );
              const connectedCount = connectedEdges.length;
              const isJctClosed = closedJunctionIds.has(inspectedJunction.id);
              const isJctCaution = cautionJunctionIds.has(inspectedJunction.id);
              const latestConnectedEdge = [...connectedEdges]
                .filter((e) => Boolean(e.updated_by_email))
                .sort(
                  (a, b) =>
                    new Date(b.updated_at).getTime() -
                    new Date(a.updated_at).getTime()
                )[0];
              return (
                <div className="absolute top-14 left-2 right-14 sm:top-16 sm:left-3 sm:right-auto sm:w-80 max-h-[calc(100dvh-70px)] overflow-y-auto z-30 rounded-2xl bg-slate-900/95 border border-purple-400/70 p-3 shadow-2xl backdrop-blur space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-purple-600/30 text-purple-200 border border-purple-400/50">
                        {uiLang === "zh"
                          ? `${t.junctionControlPrefix}（全部 ${connectedCount} ${t.allRoadsLabel}）`
                          : `${t.junctionControlPrefix} (All ${connectedCount} ${t.allRoadsLabel})`}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Ban
                          className={`w-4 h-4 shrink-0 ${
                            isJctClosed
                              ? "text-rose-400"
                              : isJctCaution
                              ? "text-amber-400"
                              : "text-purple-300"
                          }`}
                        />
                        <span className="text-xs font-extrabold uppercase tracking-wider text-white truncate">
                          {translateLocationLabel(inspectedJunction.label, uiLang)}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {getFullLocationName(
                          inspectedJunction.label,
                          inspectedJunction.full_name,
                          uiLang
                        )}{' '}•{" "}
                        {connectedCount} {t.connectedRoads}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setInspectedJunction(null)}
                      className="p-1 rounded-md text-slate-400 hover:text-white cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {latestConnectedEdge && (
                    <div
                      className={`rounded-xl px-2.5 py-1.5 text-[11px] border ${
                        isJctClosed
                          ? "bg-red-950/45 border-red-500/40 text-red-200"
                          : isJctCaution
                          ? "bg-amber-950/45 border-amber-500/40 text-amber-200"
                          : "bg-emerald-950/45 border-emerald-500/40 text-emerald-200"
                      }`}
                    >
                      <span className="opacity-85">
                        {isJctClosed
                          ? t.closedBy
                          : isJctCaution
                          ? t.cautionBy
                          : t.reopenedBy}
                      </span>{" "}
                      <span className="font-bold text-white">
                        {formatActor(
                          latestConnectedEdge.updated_by_email,
                          t.safetyTeamFallback
                        )}
                      </span>{" "}
                      •{" "}
                      {new Date(
                        latestConnectedEdge.updated_at
                      ).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  )}

                  <input
                    type="text"
                    value={junctionReason}
                    onChange={(e) => setJunctionReason(e.target.value)}
                    placeholder={t.junctionReasonPlaceholder}
                    className="w-full rounded-xl bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onSetJunctionStatus(
                          inspectedJunction,
                          "closed",
                          junctionReason
                        );
                        setInspectedJunction(null);
                      }}
                      className="py-2 px-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-[11px] font-extrabold transition cursor-pointer"
                    >
                      {t.closeJct}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSetJunctionStatus(
                          inspectedJunction,
                          "caution",
                          junctionReason
                        );
                        setInspectedJunction(null);
                      }}
                      className="py-2 px-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-extrabold transition cursor-pointer"
                    >
                      {t.caution}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSetJunctionStatus(inspectedJunction, "open", "");
                        setInspectedJunction(null);
                      }}
                      className="py-2 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold transition cursor-pointer"
                    >
                      {t.reopen}
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Roadblock Pin Detail Popover */}
            {inspectedPin && (
              <div className="absolute top-14 left-2 right-14 sm:top-16 sm:left-3 sm:right-auto sm:max-w-sm max-h-[calc(100dvh-70px)] overflow-y-auto z-30 rounded-2xl bg-slate-900/95 border border-red-500/60 p-3 shadow-2xl backdrop-blur space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Ban
                      className={`w-4 h-4 shrink-0 ${
                        inspectedPin.severity === "closed"
                          ? "text-red-400"
                          : "text-amber-400"
                      }`}
                    />
                    <span className="text-xs font-bold uppercase tracking-wider text-white">
                      {inspectedPin.severity === "closed"
                        ? t.roadblockPointTitle
                        : t.cautionPointTitle}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedPin(null)}
                    className="p-1 rounded-md text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div>
                  <p className="text-xs font-bold text-red-200">
                    {translateRoadName(inspectedPin.road_name, uiLang)}
                  </p>
                  <p className="text-xs text-slate-200 mt-1">
                    {translatePresetText(inspectedPin.reason, uiLang)}
                  </p>
                </div>
                <p className="text-[11px] text-slate-400">
                  {t.placedBy}{" "}
                  <span className="text-slate-200 font-semibold">
                    {formatActor(inspectedPin.created_by_email, t.safetyTeamFallback)}
                  </span>{" "}
                  •{" "}
                  {new Date(inspectedPin.created_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteBlockPin(inspectedPin.id);
                    setInspectedPin(null);
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t.clearRoadblockReopen}
                </button>
              </div>
            )}

            {/* Custom Alternative Route Detail Popover */}
            {inspectedAltRoute && (
              <div className="absolute top-14 left-2 right-14 sm:top-16 sm:left-3 sm:right-auto sm:max-w-sm max-h-[calc(100dvh-70px)] overflow-y-auto z-30 rounded-2xl bg-slate-900/95 border border-emerald-500/60 p-3 shadow-2xl backdrop-blur space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Route className="w-4 h-4 shrink-0 text-emerald-400" />
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-200">
                      {inspectedAltRoute.title || t.alternativeRoute}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectedAltRoute(null)}
                    className="p-1 rounded-md text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {inspectedAltRoute.note && (
                  <p className="text-xs text-slate-200">
                    {inspectedAltRoute.note}
                  </p>
                )}
                {Array.isArray(inspectedAltRoute.waypoints) &&
                  inspectedAltRoute.waypoints.length >= 2 && (
                    <p className="text-[11px] font-semibold text-emerald-300">
                      {t.estPrefix}{" "}
                      {translateEtaLabel(
                        formatSiteMetrics(
                          polylineDistance(inspectedAltRoute.waypoints)
                        ).etaLabel,
                        uiLang
                      )}{" "}
                      (~
                      {
                        formatSiteMetrics(
                          polylineDistance(inspectedAltRoute.waypoints)
                        ).meters
                      }{" "}
                      m)
                    </p>
                  )}
                <p className="text-[11px] text-slate-400">
                  {t.addedBy}{" "}
                  <span className="text-slate-200 font-semibold">
                    {formatActor(inspectedAltRoute.created_by_email, t.safetyTeamFallback)}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteAltRoute(inspectedAltRoute.id);
                    setInspectedAltRoute(null);
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-red-600/85 hover:bg-red-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t.removeAltRoute}
                </button>
              </div>
            )}

            <TransformComponent
              wrapperStyle={{ width: "100%", height: "100%" }}
              contentStyle={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <div className="relative inline-block max-w-full max-h-full">
                <img
                  src={layout.image_url}
                  alt={layout.name}
                  draggable={false}
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                      setVbHeight(
                        Math.round(
                          (img.naturalHeight / img.naturalWidth) * VB_WIDTH
                        )
                      );
                    }
                  }}
                  className={`block max-w-full w-auto h-auto rounded-lg shadow-2xl transition-all duration-300 ${
                    mapTheme === "dark"
                      ? "border border-slate-700"
                      : "border border-sky-200/80 shadow-[0_12px_36px_rgba(15,23,42,0.12)]"
                  } ${
                    isImmersiveMap
                      ? "max-h-[100dvh]"
                      : "max-h-[calc(100dvh-110px)]"
                  }`}
                  style={
                    mapTheme === "dark"
                      ? {
                          filter:
                            "invert(0.91) hue-rotate(180deg) brightness(0.94) contrast(1.12)",
                        }
                      : undefined
                  }
                />

                <svg
                  ref={svgRef}
                  viewBox={`0 0 ${VB_WIDTH} ${vbHeight}`}
                  onClick={handleSvgClick}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  className={`absolute inset-0 w-full h-full ${
                    isCrosshairMode
                      ? "cursor-crosshair"
                      : "cursor-grab active:cursor-grabbing"
                  }`}
                >
                  <defs>
                    <filter
                      id="blueGlow"
                      x="-30%"
                      y="-30%"
                      width="160%"
                      height="160%"
                    >
                      <feGaussianBlur stdDeviation="4" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                    <filter
                      id="emeraldGlow"
                      x="-30%"
                      y="-30%"
                      width="160%"
                      height="160%"
                    >
                      <feGaussianBlur stdDeviation="4" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                    <filter
                      id="emergencyGlow"
                      x="-50%"
                      y="-50%"
                      width="200%"
                      height="200%"
                    >
                      <feGaussianBlur stdDeviation="5" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  {/* 1. BASE ROAD SEGMENTS (DENSE ~45M MICRO-SECTIONS) */}
                  {edges.map((edge) => {
                    const from = nodeMap.get(edge.from_node_id);
                    const to = nodeMap.get(edge.to_node_id);
                    if (!from || !to) return null;

                    const x1 = toX(from.x_percent);
                    const y1 = toY(from.y_percent);
                    const x2 = toX(to.x_percent);
                    const y2 = toY(to.y_percent);
                    const mx = (x1 + x2) / 2;
                    const my = (y1 + y2) / 2;

                    const isClosed =
                      edge.status === "closed" || pinClosedEdgeIds.has(edge.id);
                    const isCaution =
                      !isClosed &&
                      (edge.status === "caution" ||
                        pinCautionEdgeIds.has(edge.id));
                    const isSelectedSafety =
                      mode === "safety" && selectedEdgeId === edge.id;
                    const isDraftAlt =
                      mode === "safety" &&
                      isPickingAlternate &&
                      draftAltSet.has(edge.id);

                    return (
                      <g
                        key={edge.id}
                        onClick={(e) => handleEdgeInteraction(edge, e)}
                        className={
                          isCrosshairMode ? "cursor-crosshair" : "cursor-pointer"
                        }
                      >
                        <title>
                          {edge.road_name} (
                          {isClosed
                            ? "CLOSED"
                            : isCaution
                            ? "CAUTION"
                            : "OPEN"}
                          )
                        </title>
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="transparent"
                          strokeWidth={24}
                          strokeLinecap="round"
                        />
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="#020617"
                          strokeOpacity={0.75}
                          strokeWidth={
                            isClosed
                              ? 10
                              : isSelectedSafety || isDraftAlt
                              ? 11
                              : 7
                          }
                          strokeLinecap="round"
                        />
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={
                            isDraftAlt
                              ? "#10b981"
                              : isClosed
                              ? "#ef4444"
                              : isCaution
                              ? "#f59e0b"
                              : isSelectedSafety
                              ? "#38bdf8"
                              : "#cbd5e1"
                          }
                          strokeWidth={isClosed ? 6.5 : isDraftAlt ? 7 : 4.2}
                          strokeDasharray={
                            isClosed
                              ? "10 7"
                              : isCaution
                              ? "7 5"
                              : isDraftAlt
                              ? "12 6"
                              : undefined
                          }
                          strokeLinecap="round"
                          className={
                            isDraftAlt ? "animate-safety-flow" : undefined
                          }
                        />
                        {edge.status === "closed" &&
                          !pinClosedEdgeIds.has(edge.id) && (
                            <g transform={`translate(${mx}, ${my})`} pointerEvents="none">
                              <circle
                                r={6}
                                fill="#dc2626"
                                stroke="#ffffff"
                                strokeWidth={1.4}
                              />
                              <line
                                x1={-2.8}
                                y1={0}
                                x2={2.8}
                                y2={0}
                                stroke="#ffffff"
                                strokeWidth={1.8}
                                strokeLinecap="round"
                              />
                              <g transform="translate(0, 10.5)">
                                <rect
                                  x={-18}
                                  y={-4.5}
                                  width={36}
                                  height={9}
                                  rx={3}
                                  fill="#7f1d1d"
                                  fillOpacity={0.92}
                                  stroke="#fca5a5"
                                  strokeWidth={0.75}
                                />
                                <text
                                  y={1.6}
                                  textAnchor="middle"
                                  fill="#ffffff"
                                  fontSize={5.2}
                                  fontWeight="bold"
                                >
                                  {uiLang === "zh" ? "封闭" : "CLOSED"}
                                </text>
                              </g>
                            </g>
                          )}
                        {edge.status === "caution" &&
                          !pinCautionEdgeIds.has(edge.id) && (
                            <g transform={`translate(${mx}, ${my})`}>
                              <circle
                                r={8.5}
                                fill="#f59e0b"
                                stroke="#0f172a"
                                strokeWidth={2}
                              />
                              <text
                                y={3.5}
                                textAnchor="middle"
                                fill="#0f172a"
                                fontSize={10.5}
                                fontWeight="bold"
                              >
                                !
                              </text>
                            </g>
                          )}
                      </g>
                    );
                  })}

                  {/* 2. AUTO-TRACED SHORTEST OPEN ROUTE (BLUE) */}
                  {mode === "medical" &&
                    anyPointRoute?.found &&
                    anyPointRoute.edgeIds.map((edgeId) => {
                      const edge = edges.find((e) => e.id === edgeId);
                      if (!edge) return null;
                      const from = nodeMap.get(edge.from_node_id);
                      const to = nodeMap.get(edge.to_node_id);
                      if (!from || !to) return null;
                      const x1 = toX(from.x_percent);
                      const y1 = toY(from.y_percent);
                      const x2 = toX(to.x_percent);
                      const y2 = toY(to.y_percent);

                      return (
                        <g key={`auto-${edgeId}`} pointerEvents="none">
                          <line
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke="#0284c7"
                            strokeOpacity={showAutoPrimary ? 0.55 : 0.22}
                            strokeWidth={showAutoPrimary ? 15 : 9}
                            strokeLinecap="round"
                            filter={
                              showAutoPrimary ? "url(#blueGlow)" : undefined
                            }
                          />
                          <line
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke="#38bdf8"
                            strokeOpacity={showAutoPrimary ? 1 : 0.45}
                            strokeWidth={showAutoPrimary ? 7 : 4}
                            strokeLinecap="round"
                          />
                          {showAutoPrimary && (
                            <line
                              x1={x1}
                              y1={y1}
                              x2={x2}
                              y2={y2}
                              stroke="#e0f2fe"
                              strokeWidth={3}
                              strokeDasharray="8 12"
                              strokeLinecap="round"
                              className="animate-route-flow"
                            />
                          )}
                        </g>
                      );
                    })}

                  {/* 2B. PARTIAL FINAL ROAD SEGMENT TO NEAREST DROP-OFF POINT */}
                  {mode === "medical" &&
                    anyPointRoute?.found &&
                    anyPointRoute.approachFromPoint && (
                      <g pointerEvents="none">
                        <line
                          x1={toX(anyPointRoute.approachFromPoint.x)}
                          y1={toY(anyPointRoute.approachFromPoint.y)}
                          x2={toX(anyPointRoute.dropOffPoint.x)}
                          y2={toY(anyPointRoute.dropOffPoint.y)}
                          stroke="#0284c7"
                          strokeOpacity={showAutoPrimary ? 0.55 : 0.25}
                          strokeWidth={showAutoPrimary ? 15 : 9}
                          strokeLinecap="round"
                          filter={
                            showAutoPrimary ? "url(#blueGlow)" : undefined
                          }
                        />
                        <line
                          x1={toX(anyPointRoute.approachFromPoint.x)}
                          y1={toY(anyPointRoute.approachFromPoint.y)}
                          x2={toX(anyPointRoute.dropOffPoint.x)}
                          y2={toY(anyPointRoute.dropOffPoint.y)}
                          stroke="#38bdf8"
                          strokeOpacity={showAutoPrimary ? 1 : 0.5}
                          strokeWidth={showAutoPrimary ? 7 : 4}
                          strokeLinecap="round"
                        />
                        {showAutoPrimary && (
                          <line
                            x1={toX(anyPointRoute.approachFromPoint.x)}
                            y1={toY(anyPointRoute.approachFromPoint.y)}
                            x2={toX(anyPointRoute.dropOffPoint.x)}
                            y2={toY(anyPointRoute.dropOffPoint.y)}
                            stroke="#e0f2fe"
                            strokeWidth={3}
                            strokeDasharray="8 12"
                            strokeLinecap="round"
                            className="animate-route-flow"
                          />
                        )}
                      </g>
                    )}

                  {/* 2B-ALT. AUTOMATIC NAVIGATION OVER SAFETY-DRAWN ALTERNATIVE ROUTE SEGMENTS */}
                  {mode === "medical" &&
                    anyPointRoute?.found &&
                    anyPointRoute.customRouteSegments &&
                    anyPointRoute.customRouteSegments.length > 0 &&
                    anyPointRoute.customRouteSegments.map((seg, idx) => (
                      <g key={`auto-alt-seg-${idx}`} pointerEvents="none">
                        <line
                          x1={toX(seg.from.x)}
                          y1={toY(seg.from.y)}
                          x2={toX(seg.to.x)}
                          y2={toY(seg.to.y)}
                          stroke="#0284c7"
                          strokeOpacity={showAutoPrimary ? 0.6 : 0.28}
                          strokeWidth={showAutoPrimary ? 15 : 9}
                          strokeLinecap="round"
                          filter={showAutoPrimary ? "url(#blueGlow)" : undefined}
                        />
                        <line
                          x1={toX(seg.from.x)}
                          y1={toY(seg.from.y)}
                          x2={toX(seg.to.x)}
                          y2={toY(seg.to.y)}
                          stroke="#38bdf8"
                          strokeOpacity={showAutoPrimary ? 1 : 0.55}
                          strokeWidth={showAutoPrimary ? 7 : 4}
                          strokeLinecap="round"
                        />
                        {showAutoPrimary && (
                          <line
                            x1={toX(seg.from.x)}
                            y1={toY(seg.from.y)}
                            x2={toX(seg.to.x)}
                            y2={toY(seg.to.y)}
                            stroke="#e0f2fe"
                            strokeWidth={3}
                            strokeDasharray="8 12"
                            strokeLinecap="round"
                            className="animate-route-flow"
                          />
                        )}
                      </g>
                    ))}

                  {/* 2C. OFF-ROAD FINAL APPROACH CONNECTOR & NEAREST ROAD DROP-OFF */}
                  {hasOffRoadLeg && anyPointRoute && (
                    <g pointerEvents="none">
                      <line
                        x1={toX(anyPointRoute.dropOffPoint.x)}
                        y1={toY(anyPointRoute.dropOffPoint.y)}
                        x2={toX(anyPointRoute.targetPoint.x)}
                        y2={toY(anyPointRoute.targetPoint.y)}
                        stroke="#0f172a"
                        strokeOpacity={0.85}
                        strokeWidth={7.5}
                        strokeDasharray="8 6"
                        strokeLinecap="round"
                      />
                      <line
                        x1={toX(anyPointRoute.dropOffPoint.x)}
                        y1={toY(anyPointRoute.dropOffPoint.y)}
                        x2={toX(anyPointRoute.targetPoint.x)}
                        y2={toY(anyPointRoute.targetPoint.y)}
                        stroke="#fbbf24"
                        strokeWidth={4}
                        strokeDasharray="8 6"
                        strokeLinecap="round"
                        className="animate-route-flow"
                      />
                      <g
                        transform={`translate(${toX(
                          anyPointRoute.dropOffPoint.x
                        )}, ${toY(anyPointRoute.dropOffPoint.y)})`}
                      >
                        <circle
                          r={14}
                          fill="#f59e0b"
                          fillOpacity={0.35}
                          className="animate-pulse-ring"
                        />
                        <circle
                          r={8.5}
                          fill="#f59e0b"
                          stroke="#ffffff"
                          strokeWidth={2.2}
                        />
                        <circle r={3} fill="#0f172a" />
                        <g transform="translate(0, -17)">
                          <rect
                            x={-48}
                            y={-9}
                            width={96}
                            height={16}
                            rx={5}
                            fill="#92400e"
                            fillOpacity={0.96}
                            stroke="#fde68a"
                            strokeWidth={1.1}
                          />
                          <text
                            y={2.5}
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize={8.5}
                            fontWeight="bold"
                          >
                            ROAD DROP-OFF
                          </text>
                        </g>
                      </g>
                    </g>
                  )}

                  {/* 3. SAFETY RECOMMENDED SEGMENT ALTERNATE ROUTE (EMERALD GREEN) */}
                  {mode === "medical" &&
                    !customTargetPoint &&
                    !activeEmergencyId &&
                    safetyRoute &&
                    !safetyRoute.hasBlockedEdge &&
                    safetyRoute.edgeIds.map((edgeId) => {
                      const edge = edges.find((e) => e.id === edgeId);
                      if (!edge) return null;
                      const from = nodeMap.get(edge.from_node_id);
                      const to = nodeMap.get(edge.to_node_id);
                      if (!from || !to) return null;
                      const x1 = toX(from.x_percent);
                      const y1 = toY(from.y_percent);
                      const x2 = toX(to.x_percent);
                      const y2 = toY(to.y_percent);

                      return (
                        <g key={`safety-${edgeId}`} pointerEvents="none">
                          <line
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke="#059669"
                            strokeOpacity={showSafetyPrimary ? 0.5 : 0.22}
                            strokeWidth={showSafetyPrimary ? 9 : 6}
                            strokeLinecap="round"
                            filter={
                              showSafetyPrimary
                                ? "url(#emeraldGlow)"
                                : undefined
                            }
                          />
                          <line
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke="#10b981"
                            strokeOpacity={showSafetyPrimary ? 1 : 0.5}
                            strokeWidth={showSafetyPrimary ? 4.2 : 2.8}
                            strokeLinecap="round"
                          />
                          {showSafetyPrimary && (
                            <line
                              x1={x1}
                              y1={y1}
                              x2={x2}
                              y2={y2}
                              stroke="#d1fae5"
                              strokeWidth={1.8}
                              strokeDasharray="8 7"
                              strokeLinecap="round"
                              className="animate-safety-flow"
                            />
                          )}
                        </g>
                      );
                    })}

                  {/* 3B. CUSTOM DRAWN ALTERNATIVE ROUTES */}
                  {customAltRoutes.map((route) => {
                    const pts = route.waypoints ?? [];
                    if (pts.length < 2) return null;
                    const pointsAttr = pts
                      .map((p) => `${toX(p.x)},${toY(p.y)}`)
                      .join(" ");
                    const startPt = pts[0];
                    const endPt = pts[pts.length - 1];
                    const midPt = pts[Math.floor(pts.length / 2)];

                    return (
                      <g
                        key={`custom-alt-${route.id}`}
                        onClick={(e) => {
                          if (
                            isTriggeringEmergency ||
                            isDroppingBlockPin ||
                            isDrawingAltRoute ||
                            isPickingAnyDestination
                          )
                            return;
                          e.stopPropagation();
                          clearPopovers();
                          setInspectedAltRoute(route);
                        }}
                        className={
                          isCrosshairMode ? "cursor-crosshair" : "cursor-pointer"
                        }
                      >
                        <polyline
                          points={pointsAttr}
                          fill="none"
                          stroke="transparent"
                          strokeWidth={18}
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />
                        <polyline
                          points={pointsAttr}
                          fill="none"
                          stroke="#059669"
                          strokeOpacity={0.5}
                          strokeWidth={8.5}
                          strokeLinejoin="round"
                          strokeLinecap="round"
                          filter="url(#emeraldGlow)"
                        />
                        <polyline
                          points={pointsAttr}
                          fill="none"
                          stroke="#10b981"
                          strokeWidth={4}
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />
                        <polyline
                          points={pointsAttr}
                          fill="none"
                          stroke="#ecfdf5"
                          strokeWidth={1.8}
                          strokeDasharray="8 7"
                          strokeLinejoin="round"
                          strokeLinecap="round"
                          className="animate-safety-flow"
                        />
                        <circle
                          cx={toX(startPt.x)}
                          cy={toY(startPt.y)}
                          r={4.5}
                          fill="#059669"
                          stroke="#ffffff"
                          strokeWidth={1.5}
                        />
                        <circle
                          cx={toX(endPt.x)}
                          cy={toY(endPt.y)}
                          r={5}
                          fill="#10b981"
                          stroke="#ffffff"
                          strokeWidth={1.5}
                        />
                        {route.title && (
                          <g
                            transform={`translate(${toX(midPt.x)}, ${
                              toY(midPt.y) - 13
                            })`}
                          >
                            <rect
                              x={-(route.title.length * 3.1 + 10)}
                              y={-9}
                              width={route.title.length * 6.2 + 20}
                              height={16}
                              rx={5}
                              fill="#065f46"
                              fillOpacity={0.95}
                              stroke="#6ee7b7"
                              strokeWidth={1}
                            />
                            <text
                              y={2}
                              textAnchor="middle"
                              fill="#ecfdf5"
                              fontSize={9}
                              fontWeight="bold"
                            >
                              {route.title}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}

                  {/* 3C. LIVE DRAFT ALTERNATIVE ROUTE */}
                  {isDrawingAltRoute && draftAltWaypoints.length > 0 && (
                    <g pointerEvents="none">
                      {draftAltWaypoints.length >= 2 && (
                        <>
                          <polyline
                            points={draftAltWaypoints
                              .map((p) => `${toX(p.x)},${toY(p.y)}`)
                              .join(" ")}
                            fill="none"
                            stroke="#059669"
                            strokeWidth={7.5}
                            strokeOpacity={0.45}
                            strokeLinejoin="round"
                            strokeLinecap="round"
                          />
                          <polyline
                            points={draftAltWaypoints
                              .map((p) => `${toX(p.x)},${toY(p.y)}`)
                              .join(" ")}
                            fill="none"
                            stroke="#34d399"
                            strokeWidth={3.5}
                            strokeDasharray="8 6"
                            strokeLinejoin="round"
                            strokeLinecap="round"
                            className="animate-safety-flow"
                          />
                        </>
                      )}
                      {draftAltWaypoints.map((pt, idx) => (
                        <g
                          key={`draft-wp-${idx}`}
                          transform={`translate(${toX(pt.x)}, ${toY(pt.y)})`}
                        >
                          <circle
                            r={6.5}
                            fill="#059669"
                            stroke="#ffffff"
                            strokeWidth={1.6}
                          />
                          <text
                            y={2.8}
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize={8.5}
                            fontWeight="bold"
                          >
                            {idx + 1}
                          </text>
                        </g>
                      ))}
                    </g>
                  )}

                  {/* 4. MAP NODES (ALL COMPLETE-NAMED AREAS, JUNCTIONS & CLINIC) */}
                  {nodes.map((node) => {
                    const cx = toX(node.x_percent);
                    const cy = toY(node.y_percent);
                    const isClinic = node.node_type === "clinic";
                    const isZone = node.node_type === "zone";
                    const isSelectedZone =
                      !customTargetPoint &&
                      !activeEmergencyId &&
                      selectedZoneId === node.id;
                    const isConnectSource =
                      mode === "admin" && connectFromNodeId === node.id;
                    const canDrag =
                      mode === "admin" &&
                      editorTool === "select" &&
                      !isTriggeringEmergency &&
                      !isDroppingBlockPin &&
                      !isDrawingAltRoute &&
                      !isPickingAnyDestination;

                    const isClickedNode = clickedNodeId === node.id;
                    const alwaysShowLabel =
                      isClinic ||
                      isSelectedZone ||
                      isClickedNode ||
                      isConnectSource ||
                      (showAllLabels && isZone);

                    const displayLabel = translateLocationLabel(
                      node.label,
                      uiLang
                    );
                    const fullTitle = getFullLocationName(
                      node.label,
                      node.full_name,
                      uiLang
                    );
                    const isHovered = hoveredNode?.id === node.id;
                    const pillTextW = estimateSvgTextWidth(displayLabel, 5.7, 9.4);

                    return (
                      <g
                        key={node.id}
                        transform={`translate(${cx}, ${cy})`}
                        onClick={(e) => handleNodeInteraction(node, e)}
                        onMouseEnter={() => setHoveredNode(node)}
                        onMouseLeave={() =>
                          setHoveredNode((prev) =>
                            prev?.id === node.id ? null : prev
                          )
                        }
                        onPointerDown={(e) => {
                          if (canDrag) {
                            e.stopPropagation();
                            setDraggingNodeId(node.id);
                          }
                        }}
                        className={`group ${
                          isCrosshairMode
                            ? "cursor-crosshair"
                            : canDrag
                            ? "cursor-move"
                            : "cursor-pointer"
                        }`}
                      >
                        <title>
                          {fullTitle !== displayLabel
                            ? `${displayLabel} — ${fullTitle}`
                            : displayLabel}
                        </title>

                        {isClinic && (
                          <>
                            <circle
                              r={18}
                              fill="#ef4444"
                              fillOpacity={0.35}
                              className="animate-pulse-ring"
                            />
                            <circle
                              r={15}
                              fill="#dc2626"
                              stroke="#ffffff"
                              strokeWidth={2.8}
                            />
                            <rect
                              x={-3}
                              y={-8.5}
                              width={6}
                              height={17}
                              rx={1.2}
                              fill="#ffffff"
                            />
                            <rect
                              x={-8.5}
                              y={-3}
                              width={17}
                              height={6}
                              rx={1.2}
                              fill="#ffffff"
                            />
                          </>
                        )}

                        {isZone && (
                          <>
                            {isSelectedZone && (
                              <circle
                                r={13}
                                fill="#38bdf8"
                                fillOpacity={0.4}
                                className="animate-pulse-ring"
                              />
                            )}
                            <circle r={11} fill="transparent" />
                            <circle
                              r={isSelectedZone ? 8 : 4.8}
                              fill={isSelectedZone ? "#0284c7" : "#0f172a"}
                              stroke={
                                isConnectSource
                                  ? "#facc15"
                                  : isSelectedZone
                                  ? "#ffffff"
                                  : "#38bdf8"
                              }
                              strokeWidth={isSelectedZone ? 2.2 : 1.5}
                            />
                            <circle
                              r={isSelectedZone ? 2.6 : 1.7}
                              fill={isSelectedZone ? "#ffffff" : "#38bdf8"}
                            />
                          </>
                        )}

                        {node.node_type === "intersection" && (() => {
                          const degree = nodeDegreeMap.get(node.id) ?? 0;
                          const isCustomJunction =
                            /junction/i.test(node.label) ||
                            /junction/i.test(node.full_name || "");
                          const isRealJunction = degree >= 3 || isCustomJunction;
                          const isJctClosed = closedJunctionIds.has(node.id);
                          const isJctCaution = cautionJunctionIds.has(node.id);

                          // Mid-road 2-edge splitters are NOT junctions — keep hidden outside Admin mode
                          // (unless explicitly selected) so only real T/4-way junctions appear as junction markers.
                          if (!isRealJunction) {
                            if (mode !== "admin" && !isSelectedZone && !isConnectSource) {
                              return null;
                            }
                            return (
                              <>
                                <circle r={10} fill="transparent" />
                                <circle
                                  r={isSelectedZone ? 7 : isConnectSource ? 6 : 3.5}
                                  fill={
                                    isConnectSource
                                      ? "#facc15"
                                      : isSelectedZone
                                      ? "#0284c7"
                                      : "#334155"
                                  }
                                  stroke={isSelectedZone ? "#ffffff" : "#94a3b8"}
                                  strokeWidth={1.5}
                                />
                              </>
                            );
                          }

                          // Real Main Junction (3+ connected roads): rendered as a distinct DIAMOND (◆)
                          // so Junction Closures are unmistakably separated from circular Road Closures (⛔).
                          const half = isJctClosed
                            ? 9.5
                            : isJctCaution
                            ? 8
                            : isSelectedZone
                            ? 8
                            : mode === "admin"
                            ? 6.5
                            : mode === "safety"
                            ? 6
                            : 3.6;
                          return (
                            <>
                              {isJctClosed && (
                                <rect
                                  x={-13}
                                  y={-13}
                                  width={26}
                                  height={26}
                                  rx={4}
                                  transform="rotate(45)"
                                  fill="#e11d48"
                                  fillOpacity={0.35}
                                  className="animate-pulse-ring"
                                />
                              )}
                              {isSelectedZone && !isJctClosed && (
                                <circle
                                  r={14}
                                  fill="#38bdf8"
                                  fillOpacity={0.35}
                                  className="animate-pulse-ring"
                                />
                              )}
                              <circle r={13} fill="transparent" />
                              <rect
                                x={-half}
                                y={-half}
                                width={half * 2}
                                height={half * 2}
                                rx={2.2}
                                transform="rotate(45)"
                                fill={
                                  isJctClosed
                                    ? "#9f1239"
                                    : isJctCaution
                                    ? "#d97706"
                                    : isConnectSource
                                    ? "#facc15"
                                    : isSelectedZone
                                    ? "#0284c7"
                                    : mode === "safety" || mode === "admin"
                                    ? "#1e1b4b"
                                    : "#1e293b"
                                }
                                stroke={
                                  isJctClosed
                                    ? "#fde047"
                                    : isConnectSource || isSelectedZone
                                    ? "#ffffff"
                                    : isJctCaution
                                    ? "#fef08a"
                                    : mode === "safety" || mode === "admin"
                                    ? "#c084fc"
                                    : "#64748b"
                                }
                                strokeWidth={
                                  isJctClosed
                                    ? 2.4
                                    : isSelectedZone || mode === "safety" || mode === "admin"
                                    ? 1.9
                                    : 1.2
                                }
                              />
                              {isJctClosed ? (
                                <>
                                  <g
                                    stroke="#ffffff"
                                    strokeWidth={2.2}
                                    strokeLinecap="round"
                                    pointerEvents="none"
                                  >
                                    <line x1={-4} y1={-4} x2={4} y2={4} />
                                    <line x1={4} y1={-4} x2={-4} y2={4} />
                                  </g>
                                  <g transform="translate(0, 20)" pointerEvents="none">
                                    <rect
                                      x={-33}
                                      y={-7}
                                      width={66}
                                      height={13}
                                      rx={4}
                                      fill="#4c0519"
                                      fillOpacity={0.96}
                                      stroke="#fde047"
                                      strokeWidth={1.1}
                                    />
                                    <text
                                      y={2.3}
                                      textAnchor="middle"
                                      fill="#fef08a"
                                      fontSize={7.5}
                                      fontWeight="bold"
                                    >
                                      {t.jctClosedShort}
                                    </text>
                                  </g>
                                </>
                              ) : (mode === "safety" || mode === "admin") && !isJctCaution && (
                                <g
                                  stroke="#e9d5ff"
                                  strokeWidth={1.3}
                                  strokeLinecap="round"
                                  pointerEvents="none"
                                >
                                  <line x1={-2.6} y1={0} x2={2.6} y2={0} />
                                  <line x1={0} y1={-2.6} x2={0} y2={2.6} />
                                </g>
                              )}
                            </>
                          );
                        })()}

                        {(isClinic || isZone || isSelectedZone || isClickedNode || isConnectSource || (mode === "admin" && showAllLabels)) && !isHovered && (() => {
                          const isHighlightedPill =
                            isClinic || isSelectedZone || isClickedNode || isConnectSource;
                          const compactPillW = estimateSvgTextWidth(
                            displayLabel,
                            4.9,
                            8.2
                          );
                          return (
                            <g
                              transform={`translate(0, ${
                                isClinic
                                  ? -21
                                  : isSelectedZone || isClickedNode
                                  ? -15
                                  : -9.5
                              })`}
                              pointerEvents="none"
                              className={
                                alwaysShowLabel
                                  ? "opacity-100"
                                  : "opacity-0 group-hover:opacity-100 transition-opacity duration-150"
                              }
                            >
                              {isHighlightedPill ? (
                                <>
                                  <rect
                                    x={-(compactPillW / 2 + 6)}
                                    y={-8.5}
                                    width={compactPillW + 12}
                                    height={14}
                                    rx={4.5}
                                    fill={
                                      isClinic
                                        ? "#991b1b"
                                        : isSelectedZone || isClickedNode
                                        ? "#0369a1"
                                        : "#1e1b4b"
                                    }
                                    fillOpacity={0.86}
                                    stroke={
                                      isClinic
                                        ? "#fca5a5"
                                        : isSelectedZone || isClickedNode
                                        ? "#7dd3fc"
                                        : "#c084fc"
                                    }
                                    strokeWidth={0.9}
                                  />
                                  <text
                                    y={1.6}
                                    textAnchor="middle"
                                    fill="#ffffff"
                                    fontSize={7.5}
                                    fontWeight="bold"
                                  >
                                    {displayLabel}
                                  </text>
                                </>
                              ) : (
                                <text
                                  y={1.2}
                                  textAnchor="middle"
                                  fill={mapTheme === "dark" ? "#f8fafc" : "#0f172a"}
                                  stroke={mapTheme === "dark" ? "#060f24" : "#ffffff"}
                                  strokeWidth={2.4}
                                  strokeLinejoin="round"
                                  style={{ paintOrder: "stroke fill" }}
                                  fontSize={6.5}
                                  fontWeight="700"
                                >
                                  {displayLabel}
                                </text>
                              )}
                            </g>
                          );
                        })()}
                      </g>
                    );
                  })}

                  {/* 4A-HOVER: FULL NAME FLOATING TOOLTIP ON MOUSE HOVER */}
                  {hoveredNode && (() => {
                    const hx = toX(hoveredNode.x_percent);
                    const hy = toY(hoveredNode.y_percent);
                    const shortLabel = translateLocationLabel(
                      hoveredNode.label,
                      uiLang
                    );
                    const fullLabel = getFullLocationName(
                      hoveredNode.label,
                      hoveredNode.full_name,
                      uiLang
                    );
                    const hasDistinctFull = fullLabel !== shortLabel;
                    const boxW = Math.min(
                      420,
                      Math.max(
                        estimateSvgTextWidth(shortLabel, 6.4, 10.2) + 26,
                        estimateSvgTextWidth(fullLabel, 5.2, 8.8) + 26
                      )
                    );
                    const boxH = hasDistinctFull ? 34 : 21;
                    const clampedX = Math.max(
                      boxW / 2 + 8,
                      Math.min(VB_WIDTH - boxW / 2 - 8, hx)
                    );
                    const showBelow = hy < boxH + 26;
                    const boxY = showBelow ? hy + 16 : hy - boxH - 16;
                    const isClinicHover = hoveredNode.node_type === "clinic";

                    return (
                      <g pointerEvents="none">
                        <rect
                          x={clampedX - boxW / 2}
                          y={boxY}
                          width={boxW}
                          height={boxH}
                          rx={7}
                          fill={isClinicHover ? "#7f1d1d" : "#020617"}
                          fillOpacity={0.96}
                          stroke={isClinicHover ? "#fca5a5" : "#38bdf8"}
                          strokeWidth={1.5}
                        />
                        <text
                          x={clampedX}
                          y={boxY + (hasDistinctFull ? 13 : 13.5)}
                          textAnchor="middle"
                          fill={isClinicHover ? "#fecaca" : "#38bdf8"}
                          fontSize={9.2}
                          fontWeight="bold"
                        >
                          {shortLabel}
                        </text>
                        {hasDistinctFull && (
                          <text
                            x={clampedX}
                            y={boxY + 26}
                            textAnchor="middle"
                            fill="#f8fafc"
                            fontSize={8.2}
                            fontWeight="600"
                          >
                            {fullLabel.length > 68
                              ? `${fullLabel.slice(0, 66)}…`
                              : fullLabel}
                          </text>
                        )}
                      </g>
                    );
                  })()}

                  {/* 4B. CUSTOM "GO ANYWHERE" TAPPED DESTINATION PIN */}
                  {mode === "medical" &&
                    customTargetPoint &&
                    !activeEmergencyId && (
                      <g
                        transform={`translate(${toX(
                          customTargetPoint.x
                        )}, ${toY(customTargetPoint.y)})`}
                        pointerEvents="none"
                      >
                        <circle
                          r={19}
                          fill="#38bdf8"
                          fillOpacity={0.35}
                          className="animate-pulse-ring"
                        />
                        <circle
                          r={11}
                          fill="#0284c7"
                          stroke="#ffffff"
                          strokeWidth={2.8}
                        />
                        <circle r={4} fill="#ffffff" />
                        <g transform="translate(0, -19)">
                          <rect
                            x={-(customTargetPoint.label.length * 3.1 + 10)}
                            y={-10}
                            width={customTargetPoint.label.length * 6.2 + 20}
                            height={17}
                            rx={6}
                            fill="#0369a1"
                            fillOpacity={0.96}
                            stroke="#bae6fd"
                            strokeWidth={1.2}
                          />
                          <text
                            y={2}
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize={9}
                            fontWeight="bold"
                          >
                            {customTargetPoint.label}
                          </text>
                        </g>
                      </g>
                    )}

                  {/* 5. DROPPED ROADBLOCK PINS */}
                  {blockPins.map((pin) => {
                    const px = toX(pin.x_percent);
                    const py = toY(pin.y_percent);
                    const isClosed = pin.severity === "closed";

                    return (
                      <g
                        key={pin.id}
                        transform={`translate(${px}, ${py})`}
                        onClick={(e) => {
                          if (
                            isTriggeringEmergency ||
                            isDroppingBlockPin ||
                            isDrawingAltRoute ||
                            isPickingAnyDestination
                          )
                            return;
                          e.stopPropagation();
                          clearPopovers();
                          setInspectedPin(pin);
                        }}
                        className="cursor-pointer"
                      >
                        <circle
                          r={11.5}
                          fill={isClosed ? "#ef4444" : "#f59e0b"}
                          fillOpacity={0.3}
                          className="animate-pulse-ring"
                        />
                        <circle
                          r={7.5}
                          fill={isClosed ? "#dc2626" : "#d97706"}
                          stroke="#ffffff"
                          strokeWidth={1.6}
                        />
                        {isClosed ? (
                          <line
                            x1={-3.5}
                            y1={0}
                            x2={3.5}
                            y2={0}
                            stroke="#ffffff"
                            strokeWidth={2.2}
                            strokeLinecap="round"
                          />
                        ) : (
                          <text
                            y={3}
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize={9}
                            fontWeight="bold"
                          >
                            !
                          </text>
                        )}
                        <g transform="translate(0, 13.5)">
                          <rect
                            x={-24}
                            y={-5}
                            width={48}
                            height={10}
                            rx={3.5}
                            fill={isClosed ? "#7f1d1d" : "#78350f"}
                            fillOpacity={0.92}
                            stroke={isClosed ? "#fca5a5" : "#fcd34d"}
                            strokeWidth={0.8}
                          />
                          <text
                            y={1.8}
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize={5.6}
                            fontWeight="bold"
                          >
                            {isClosed
                              ? uiLang === "zh"
                                ? "已封路"
                                : "BLOCKED"
                              : uiLang === "zh"
                              ? "慢行"
                              : "CAUTION"}
                          </text>
                        </g>
                      </g>
                    );
                  })}

                  {/* 6. LIVE EMERGENCY ALARM BEACONS (HIGHEST VISUAL PRIORITY) */}
                  {activeAlerts.map((alert) => {
                    const ex = toX(alert.x_percent);
                    const ey = toY(alert.y_percent);
                    const isFocused = activeEmergencyId === alert.id;
                    const badgeText = `EMERGENCY: ${alert.location_name}`;

                    return (
                      <g
                        key={alert.id}
                        transform={`translate(${ex}, ${ey})`}
                        onClick={(e) => {
                          if (
                            isTriggeringEmergency ||
                            isDroppingBlockPin ||
                            isDrawingAltRoute ||
                            isPickingAnyDestination
                          )
                            return;
                          e.stopPropagation();
                          clearPopovers();
                          setInspectedEmergency(alert);
                        }}
                        className="cursor-pointer"
                      >
                        <circle
                          r={isFocused ? 30 : 25}
                          fill="#f43f5e"
                          fillOpacity={0.35}
                          className="animate-pulse-ring"
                        />
                        <circle
                          r={18}
                          fill="#e11d48"
                          fillOpacity={0.5}
                          filter="url(#emergencyGlow)"
                        />
                        <circle
                          r={14}
                          fill="#dc2626"
                          stroke="#ffffff"
                          strokeWidth={3}
                        />
                        <text
                          y={4.5}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize={12}
                          fontWeight="900"
                        >
                          SOS
                        </text>
                        <g transform="translate(0, -24)">
                          <rect
                            x={-(badgeText.length * 3.1 + 10)}
                            y={-11}
                            width={badgeText.length * 6.2 + 20}
                            height={19}
                            rx={6}
                            fill="#be123c"
                            fillOpacity={0.98}
                            stroke="#ffffff"
                            strokeWidth={1.5}
                          />
                          <text
                            y={2.5}
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize={9.5}
                            fontWeight="bold"
                          >
                            {badgeText}
                          </text>
                        </g>
                      </g>
                    );
                  })}

                  {/* 7. PENDING ROADBLOCK OR EMERGENCY PREVIEW */}
                  {pendingBlockPoint && (
                    <g
                      transform={`translate(${toX(pendingBlockPoint.x)}, ${toY(
                        pendingBlockPoint.y
                      )})`}
                      pointerEvents="none"
                    >
                      <circle
                        r={20}
                        fill="#ef4444"
                        fillOpacity={0.4}
                        className="animate-pulse-ring"
                      />
                      <circle
                        r={12}
                        fill="#ef4444"
                        stroke="#ffffff"
                        strokeWidth={2.5}
                        strokeDasharray="4 2"
                      />
                      <circle r={3.5} fill="#ffffff" />
                    </g>
                  )}

                  {pendingEmergencyPoint && (
                    <g
                      transform={`translate(${toX(
                        pendingEmergencyPoint.x
                      )}, ${toY(pendingEmergencyPoint.y)})`}
                      pointerEvents="none"
                    >
                      <circle
                        r={26}
                        fill="#f43f5e"
                        fillOpacity={0.45}
                        className="animate-pulse-ring"
                      />
                      <circle
                        r={14}
                        fill="#e11d48"
                        stroke="#ffffff"
                        strokeWidth={3}
                        strokeDasharray="5 3"
                      />
                      <text
                        y={4}
                        textAnchor="middle"
                        fill="#ffffff"
                        fontSize={10}
                        fontWeight="bold"
                      >
                        SOS
                      </text>
                    </g>
                  )}
                </svg>
              </div>
            </TransformComponent>

            {mode === "admin" &&
              !isTriggeringEmergency &&
              !isDroppingBlockPin &&
              !isDrawingAltRoute &&
              !isPickingAnyDestination && (
                <div className="absolute bottom-3 right-3 z-20 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700 text-[11px] text-slate-200 flex items-center gap-1.5 backdrop-blur">
                  <Crosshair className="w-3.5 h-3.5 text-sky-400" />
                  {editorTool === "select" && "Drag nodes to reposition"}
                  {editorTool === "add_intersection" &&
                    "Tap any road or open space to add a clickable Junction"}
                  {editorTool === "add_zone" &&
                    "Tap/click map to place a Zone pin"}
                  {editorTool === "add_clinic" &&
                    "Tap/click map to set Medical Clinic"}
                  {editorTool === "connect_road" &&
                    (connectFromNodeId
                      ? "Now tap the second node to connect road"
                      : "Tap first node to start a road segment")}
                  {editorTool === "delete" &&
                    "Tap any node or road segment to delete"}
                </div>
              )}
          </>
        )}
      </TransformWrapper>
    </div>
  );
}
