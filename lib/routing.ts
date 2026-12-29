import type {
  ComputedRoute,
  MapNode,
  RecommendedRoute,
  ResolvedSafetyRoute,
  RoadBlockPin,
  RoadEdge,
  RoutePoint,
} from "@/types/database";

const CAUTION_WEIGHT_MULTIPLIER = 1.35;

/**
 * Euclidean distance in normalized 0..100 map coordinates.
 */
export function edgeDistance(
  edge: RoadEdge,
  nodeMap: Map<string, MapNode>
): number {
  const from = nodeMap.get(edge.from_node_id);
  const to = nodeMap.get(edge.to_node_id);
  if (!from || !to) return 0;
  return Math.hypot(to.x_percent - from.x_percent, to.y_percent - from.y_percent);
}

/**
 * Total Euclidean length of a freehand waypoint polyline in normalized 0..100 coordinates.
 */
export function polylineDistance(points: RoutePoint[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  return total;
}

/**
 * Projects a tapped (xPercent, yPercent) point onto the nearest road segment.
 * If within `snapThreshold` normalized units, returns the snapped point and edge;
 * otherwise returns null (custom off-road / yard point).
 */
export function findNearestRoadPoint(
  xPercent: number,
  yPercent: number,
  nodes: MapNode[],
  edges: RoadEdge[],
  snapThreshold = 4.0
): {
  edge: RoadEdge;
  snappedX: number;
  snappedY: number;
  distance: number;
} | null {
  const nodeMap = new Map<string, MapNode>(nodes.map((n) => [n.id, n]));
  let best: {
    edge: RoadEdge;
    snappedX: number;
    snappedY: number;
    distance: number;
  } | null = null;

  for (const edge of edges) {
    const a = nodeMap.get(edge.from_node_id);
    const b = nodeMap.get(edge.to_node_id);
    if (!a || !b) continue;

    const dx = b.x_percent - a.x_percent;
    const dy = b.y_percent - a.y_percent;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0) {
      t = ((xPercent - a.x_percent) * dx + (yPercent - a.y_percent) * dy) / lenSq;
      t = Math.max(0, Math.min(1, t));
    }

    const projX = a.x_percent + t * dx;
    const projY = a.y_percent + t * dy;
    const dist = Math.hypot(xPercent - projX, yPercent - projY);

    if (dist <= snapThreshold && (!best || dist < best.distance)) {
      best = {
        edge,
        snappedX: Math.round(projX * 100) / 100,
        snappedY: Math.round(projY * 100) / 100,
        distance: dist,
      };
    }
  }

  return best;
}

const PIN_GEOMETRIC_BLOCK_RADIUS = 0.9;

function pointToSegmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  let t = 0;
  if (lenSq > 0) {
    t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
  }
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return Math.hypot(px - projX, py - projY);
}

/**
 * Collects all edges blocked or marked caution by active RoadBlockPins.
 * Checks both `pin.nearest_edge_id` AND geometric segment proximity so no route
 * can ever pass through or visually overlap a blocked pin.
 */
function collectPinAffectedEdges(
  edges: RoadEdge[],
  nodeMap: Map<string, MapNode>,
  blockPins: RoadBlockPin[]
): { pinClosedEdgeIds: Set<string>; pinCautionEdgeIds: Set<string> } {
  const pinClosedEdgeIds = new Set<string>();
  const pinCautionEdgeIds = new Set<string>();

  for (const pin of blockPins) {
    if (pin.nearest_edge_id) {
      if (pin.severity === "closed") {
        pinClosedEdgeIds.add(pin.nearest_edge_id);
      } else if (pin.severity === "caution") {
        pinCautionEdgeIds.add(pin.nearest_edge_id);
      }
    }

    for (const edge of edges) {
      const a = nodeMap.get(edge.from_node_id);
      const b = nodeMap.get(edge.to_node_id);
      if (!a || !b) continue;
      const d = pointToSegmentDistance(
        pin.x_percent,
        pin.y_percent,
        a.x_percent,
        a.y_percent,
        b.x_percent,
        b.y_percent
      );
      if (d <= PIN_GEOMETRIC_BLOCK_RADIUS) {
        if (pin.severity === "closed") {
          pinClosedEdgeIds.add(edge.id);
        } else if (pin.severity === "caution") {
          pinCautionEdgeIds.add(edge.id);
        }
      }
    }
  }

  return { pinClosedEdgeIds, pinCautionEdgeIds };
}

/**
 * Builds virtual nodes and road edges from Safety-drawn alternative routes
 * (`waypoints`) so Dijkstra / automatic navigation can actually drive through them.
 */
function buildAltRouteAugmentation(
  nodes: MapNode[],
  edges: RoadEdge[],
  customAltRoutes: RecommendedRoute[],
  layoutIdFallback = ""
): { augNodes: MapNode[]; augEdges: RoadEdge[]; virtualEdgeIds: Set<string>; virtualNodeMap: Map<string, RoutePoint> } {
  const virtualEdgeIds = new Set<string>();
  const virtualNodeMap = new Map<string, RoutePoint>();
  const waypointRoutes = customAltRoutes.filter(
    (r) => Array.isArray(r.waypoints) && r.waypoints.length >= 2
  );
  if (waypointRoutes.length === 0 || nodes.length === 0) {
    return { augNodes: nodes, augEdges: edges, virtualEdgeIds, virtualNodeMap };
  }

  const augNodes: MapNode[] = [...nodes];
  const augEdges: RoadEdge[] = [...edges];
  const SNAP_RADIUS = 7.5;

  const findNearestNode = (pt: RoutePoint): MapNode | null => {
    let best: MapNode | null = null;
    let bestD = Infinity;
    for (const n of nodes) {
      const d = Math.hypot(pt.x - n.x_percent, pt.y - n.y_percent);
      if (d <= SNAP_RADIUS && d < bestD) {
        best = n;
        bestD = d;
      }
    }
    return best;
  };

  for (const rec of waypointRoutes) {
    const pts = rec.waypoints!;
    const routeLabel = rec.title?.trim() || "Alt Bypass Route";
    const layoutId = rec.layout_id || layoutIdFallback;
    let prevNodeId: string | null = null;

    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const vId = `__alt_${rec.id}_${i}`;
      augNodes.push({
        id: vId,
        layout_id: layoutId,
        x_percent: pt.x,
        y_percent: pt.y,
        label: routeLabel,
        node_type: "intersection",
      });
      virtualNodeMap.set(vId, pt);

      if (prevNodeId) {
        const segId = `__alt_e_${rec.id}_${i}`;
        virtualEdgeIds.add(segId);
        augEdges.push({
          id: segId,
          layout_id: layoutId,
          from_node_id: prevNodeId,
          to_node_id: vId,
          road_name: routeLabel,
          status: "open",
          is_safety_recommended: true,
          reason: null,
          updated_by_email: null,
          updated_at: rec.updated_at,
        });
      }

      // Snap endpoints (and any waypoint very close to an existing road node) to the road network
      const isEndpoint = i === 0 || i === pts.length - 1;
      const near = findNearestNode(pt);
      if (near) {
        const distToNear = Math.hypot(pt.x - near.x_percent, pt.y - near.y_percent);
        if (isEndpoint || distToNear <= 3.0) {
          const linkId = `__alt_link_${rec.id}_${i}`;
          virtualEdgeIds.add(linkId);
          augEdges.push({
            id: linkId,
            layout_id: layoutId,
            from_node_id: near.id,
            to_node_id: vId,
            road_name: routeLabel,
            status: "open",
            is_safety_recommended: true,
            reason: null,
            updated_by_email: null,
            updated_at: rec.updated_at,
          });
        }
      }

      prevNodeId = vId;
    }
  }

  return { augNodes, augEdges, virtualEdgeIds, virtualNodeMap };
}

/**
 * Client-side Dijkstra shortest-path algorithm weighted by Euclidean distance.
 * Excludes all `closed` edges (and edges blocked by an active `closed` RoadBlockPin)
 * and applies a mild penalty to `caution` edges or `caution` RoadBlockPins.
 */
export function findShortestOpenRoute(
  nodes: MapNode[],
  edges: RoadEdge[],
  originNodeId: string,
  targetNodeId: string,
  options?: {
    preferSafetyRecommended?: boolean;
    blockPins?: RoadBlockPin[];
    customAltRoutes?: RecommendedRoute[];
  }
): ComputedRoute & {
  customRouteSegments?: Array<{ from: RoutePoint; to: RoutePoint; label: string }>;
} {
  if (originNodeId === targetNodeId) {
    return {
      found: true,
      nodeIds: [originNodeId],
      edgeIds: [],
      totalDistance: 0,
      hasCaution: false,
      roadNames: [],
    };
  }

  const { augNodes, augEdges, virtualEdgeIds } = buildAltRouteAugmentation(
    nodes,
    edges,
    options?.customAltRoutes ?? []
  );
  const nodeMap = new Map<string, MapNode>(augNodes.map((n) => [n.id, n]));
  if (!nodeMap.has(originNodeId) || !nodeMap.has(targetNodeId)) {
    return {
      found: false,
      nodeIds: [],
      edgeIds: [],
      totalDistance: 0,
      hasCaution: false,
      roadNames: [],
    };
  }

  const { pinClosedEdgeIds, pinCautionEdgeIds } = collectPinAffectedEdges(
    edges,
    nodeMap,
    options?.blockPins ?? []
  );

  // Build undirected adjacency list of passable (non-closed) edges
  const adjacency = new Map<
    string,
    Array<{
      neighborId: string;
      edge: RoadEdge;
      weight: number;
      rawDist: number;
      isCaution: boolean;
    }>
  >();

  for (const node of augNodes) {
    adjacency.set(node.id, []);
  }

  for (const edge of augEdges) {
    if (edge.status === "closed" || pinClosedEdgeIds.has(edge.id)) continue;
    const rawDist = Math.max(edgeDistance(edge, nodeMap), 0.01);
    const isCaution =
      edge.status === "caution" || pinCautionEdgeIds.has(edge.id);
    let weight = isCaution ? rawDist * CAUTION_WEIGHT_MULTIPLIER : rawDist;
    if (virtualEdgeIds.has(edge.id)) {
      weight *= 0.82;
    } else if (options?.preferSafetyRecommended && edge.is_safety_recommended) {
      weight *= 0.85;
    }

    adjacency.get(edge.from_node_id)?.push({
      neighborId: edge.to_node_id,
      edge,
      weight,
      rawDist,
      isCaution,
    });
    adjacency.get(edge.to_node_id)?.push({
      neighborId: edge.from_node_id,
      edge,
      weight,
      rawDist,
      isCaution,
    });
  }

  const dist = new Map<string, number>();
  const prevNode = new Map<string, string>();
  const prevEdge = new Map<string, { edge: RoadEdge; isCaution: boolean }>();
  const visited = new Set<string>();

  for (const node of nodes) {
    dist.set(node.id, Infinity);
  }
  dist.set(originNodeId, 0);

  while (visited.size < nodes.length) {
    let currentId: string | null = null;
    let smallestDist = Infinity;

    for (const [id, d] of dist.entries()) {
      if (!visited.has(id) && d < smallestDist) {
        smallestDist = d;
        currentId = id;
      }
    }

    if (currentId === null || smallestDist === Infinity) break;
    if (currentId === targetNodeId) break;

    visited.add(currentId);

    const neighbors = adjacency.get(currentId) ?? [];
    for (const { neighborId, edge, weight, isCaution } of neighbors) {
      if (visited.has(neighborId)) continue;
      const candidate = smallestDist + weight;
      if (candidate < (dist.get(neighborId) ?? Infinity)) {
        dist.set(neighborId, candidate);
        prevNode.set(neighborId, currentId);
        prevEdge.set(neighborId, { edge, isCaution });
      }
    }
  }

  if (!prevNode.has(targetNodeId)) {
    return {
      found: false,
      nodeIds: [],
      edgeIds: [],
      totalDistance: 0,
      hasCaution: false,
      roadNames: [],
    };
  }

  const nodeIds: string[] = [];
  const edgeIds: string[] = [];
  const roadNames: string[] = [];
  const customRouteSegments: Array<{ from: RoutePoint; to: RoutePoint; label: string }> = [];
  let hasCaution = false;
  let totalDistance = 0;

  let cursor: string | undefined = targetNodeId;
  while (cursor) {
    nodeIds.unshift(cursor);
    const entry = prevEdge.get(cursor);
    if (entry) {
      if (virtualEdgeIds.has(entry.edge.id)) {
        const fromNode = nodeMap.get(entry.edge.from_node_id);
        const toNode = nodeMap.get(entry.edge.to_node_id);
        if (fromNode && toNode) {
          customRouteSegments.unshift({
            from: { x: fromNode.x_percent, y: fromNode.y_percent },
            to: { x: toNode.x_percent, y: toNode.y_percent },
            label: entry.edge.road_name,
          });
        }
      } else {
        edgeIds.unshift(entry.edge.id);
      }
      roadNames.unshift(entry.edge.road_name);
      if (entry.isCaution) hasCaution = true;
      totalDistance += edgeDistance(entry.edge, nodeMap);
    }
    cursor = prevNode.get(cursor);
  }

  return {
    found: true,
    nodeIds,
    edgeIds,
    totalDistance,
    hasCaution,
    roadNames,
    customRouteSegments: customRouteSegments.length > 0 ? customRouteSegments : undefined,
  };
}

/**
 * Finds the best matching Safety / Custom Alternative route for a destination zone.
 * Supports both road-segment (`edge_ids`) and freehand waypoint (`waypoints`) routes.
 */
export function resolveSafetyRecommendedRoute(
  nodes: MapNode[],
  edges: RoadEdge[],
  recommendedRoutes: RecommendedRoute[],
  targetZoneNodeId: string | null,
  blockPins: RoadBlockPin[] = []
): ResolvedSafetyRoute | null {
  if (recommendedRoutes.length === 0) return null;

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const edgeMap = new Map(edges.map((e) => [e.id, e]));
  const pinClosedEdgeIds = new Set(
    blockPins
      .filter((p) => p.severity === "closed" && p.nearest_edge_id)
      .map((p) => p.nearest_edge_id as string)
  );

  const hasGeometry = (r: RecommendedRoute) =>
    r.edge_ids.length > 0 || (Array.isArray(r.waypoints) && r.waypoints.length >= 2);

  // Sort most recently updated first
  const sorted = [...recommendedRoutes].sort(
    (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
  );

  // 1. Exact target zone match
  let match = targetZoneNodeId
    ? sorted.find((r) => r.target_zone_node_id === targetZoneNodeId && hasGeometry(r))
    : undefined;

  // 2. Fallback to general site-wide bypass route
  if (!match) {
    match = sorted.find((r) => {
      if (r.target_zone_node_id !== null || !hasGeometry(r)) return false;
      if (!r.blocked_edge_id) return true;
      const blocked = edgeMap.get(r.blocked_edge_id);
      return (
        !blocked ||
        blocked.status === "closed" ||
        pinClosedEdgeIds.has(blocked.id)
      );
    });
  }

  if (!match) return null;

  // Custom waypoint-drawn alternative route
  if (Array.isArray(match.waypoints) && match.waypoints.length >= 2) {
    return {
      route: match,
      edgeIds: [],
      waypoints: match.waypoints,
      hasBlockedEdge: false,
      roadNames: [match.title?.trim() || "Custom Alternative Route"],
      totalDistance: polylineDistance(match.waypoints),
    };
  }

  // Segment-based Safety recommended route
  const validEdges = match.edge_ids
    .map((id) => edgeMap.get(id))
    .filter((e): e is RoadEdge => Boolean(e));

  if (validEdges.length === 0) return null;

  const hasBlockedEdge = validEdges.some(
    (e) => e.status === "closed" || pinClosedEdgeIds.has(e.id)
  );
  const totalDistance = validEdges.reduce(
    (sum, e) => sum + edgeDistance(e, nodeMap),
    0
  );

  return {
    route: match,
    edgeIds: validEdges.map((e) => e.id),
    waypoints: [],
    hasBlockedEdge,
    roadNames: validEdges.map((e) => e.road_name),
    totalDistance,
  };
}

/**
 * Checks whether two edge-ID sets represent different routes.
 */
export function routesDiffer(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return true;
  const setA = new Set(a);
  return b.some((id) => !setA.has(id));
}

/**
 * Computes the shortest open ambulance route from `originNodeId` to ANY target
 * coordinate `(targetX, targetY)` on the map.
 * If roads don't reach `(targetX, targetY)`, it routes along open roads (avoiding
 * closed edges and active `closed` RoadBlockPins) to the nearest reachable point
 * on an open road segment (`dropOffPoint`), then reports the remaining off-road
 * approach distance to `targetPoint`.
 */
export function findRouteToAnyPoint(
  nodes: MapNode[],
  edges: RoadEdge[],
  originNodeId: string,
  targetX: number,
  targetY: number,
  targetLabel: string,
  options?: { blockPins?: RoadBlockPin[]; customAltRoutes?: RecommendedRoute[] }
): import("@/types/database").AnyPointRoute {
  const empty: import("@/types/database").AnyPointRoute = {
    found: false,
    edgeIds: [],
    roadNames: [],
    approachFromPoint: null,
    dropOffPoint: { x: targetX, y: targetY },
    dropOffRoadName: "",
    targetPoint: { x: targetX, y: targetY },
    targetLabel,
    driveDistance: 0,
    offRoadDistance: 0,
    hasCaution: false,
  };

  const { augNodes, augEdges, virtualEdgeIds } = buildAltRouteAugmentation(
    nodes,
    edges,
    options?.customAltRoutes ?? []
  );
  const nodeMap = new Map<string, MapNode>(augNodes.map((n) => [n.id, n]));
  const origin = nodeMap.get(originNodeId);
  if (!origin) return empty;

  const { pinClosedEdgeIds, pinCautionEdgeIds } = collectPinAffectedEdges(
    edges,
    nodeMap,
    options?.blockPins ?? []
  );

  const adjacency = new Map<
    string,
    Array<{
      neighborId: string;
      edge: RoadEdge;
      weight: number;
      rawDist: number;
      isCaution: boolean;
    }>
  >();
  for (const node of augNodes) adjacency.set(node.id, []);

  const openEdges: RoadEdge[] = [];
  for (const edge of augEdges) {
    if (edge.status === "closed" || pinClosedEdgeIds.has(edge.id)) continue;
    openEdges.push(edge);
    const rawDist = Math.max(edgeDistance(edge, nodeMap), 0.01);
    const isCaution =
      edge.status === "caution" || pinCautionEdgeIds.has(edge.id);
    let weight = isCaution ? rawDist * CAUTION_WEIGHT_MULTIPLIER : rawDist;
    if (virtualEdgeIds.has(edge.id)) {
      weight *= 0.82;
    }

    adjacency.get(edge.from_node_id)?.push({
      neighborId: edge.to_node_id,
      edge,
      weight,
      rawDist,
      isCaution,
    });
    adjacency.get(edge.to_node_id)?.push({
      neighborId: edge.from_node_id,
      edge,
      weight,
      rawDist,
      isCaution,
    });
  }

  const dist = new Map<string, number>();
  const rawDistMap = new Map<string, number>();
  const prevNode = new Map<string, string>();
  const prevEdge = new Map<string, { edge: RoadEdge; isCaution: boolean }>();
  const visited = new Set<string>();

  for (const node of nodes) {
    dist.set(node.id, Infinity);
    rawDistMap.set(node.id, Infinity);
  }
  dist.set(originNodeId, 0);
  rawDistMap.set(originNodeId, 0);

  while (visited.size < nodes.length) {
    let currentId: string | null = null;
    let smallest = Infinity;
    for (const [id, d] of dist.entries()) {
      if (!visited.has(id) && d < smallest) {
        smallest = d;
        currentId = id;
      }
    }
    if (currentId === null || smallest === Infinity) break;
    visited.add(currentId);

    for (const { neighborId, edge, weight, rawDist, isCaution } of adjacency.get(
      currentId
    ) ?? []) {
      if (visited.has(neighborId)) continue;
      const cand = smallest + weight;
      if (cand < (dist.get(neighborId) ?? Infinity)) {
        dist.set(neighborId, cand);
        rawDistMap.set(neighborId, (rawDistMap.get(currentId) ?? 0) + rawDist);
        prevNode.set(neighborId, currentId);
        prevEdge.set(neighborId, { edge, isCaution });
      }
    }
  }

  const reconstruct = (nodeId: string) => {
    const edgeIds: string[] = [];
    const roadNames: string[] = [];
    const customRouteSegments: Array<{ from: RoutePoint; to: RoutePoint; label: string }> = [];
    let hasCaution = false;
    let cursor: string | undefined = nodeId;
    while (cursor) {
      const entry = prevEdge.get(cursor);
      if (entry) {
        if (virtualEdgeIds.has(entry.edge.id)) {
          const fromNode = nodeMap.get(entry.edge.from_node_id);
          const toNode = nodeMap.get(entry.edge.to_node_id);
          if (fromNode && toNode) {
            customRouteSegments.unshift({
              from: { x: fromNode.x_percent, y: fromNode.y_percent },
              to: { x: toNode.x_percent, y: toNode.y_percent },
              label: entry.edge.road_name,
            });
          }
        } else {
          edgeIds.unshift(entry.edge.id);
        }
        roadNames.unshift(entry.edge.road_name);
        if (entry.isCaution) hasCaution = true;
      }
      cursor = prevNode.get(cursor);
    }
    return { edgeIds, roadNames, hasCaution, customRouteSegments };
  };

  let bestCandidate: {
    baseNodeId: string;
    approachFromPoint: RoutePoint | null;
    dropOffPoint: RoutePoint;
    dropOffRoadName: string;
    extraEdgeCaution: boolean;
    driveDistance: number;
    offRoadDistance: number;
  } | null = null;

  for (const edge of openEdges) {
    const a = nodeMap.get(edge.from_node_id);
    const b = nodeMap.get(edge.to_node_id);
    if (!a || !b) continue;
    const aReach = (dist.get(a.id) ?? Infinity) < Infinity;
    const bReach = (dist.get(b.id) ?? Infinity) < Infinity;
    if (!aReach && !bReach) continue;

    const dx = b.x_percent - a.x_percent;
    const dy = b.y_percent - a.y_percent;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0) {
      t = ((targetX - a.x_percent) * dx + (targetY - a.y_percent) * dy) / lenSq;
      t = Math.max(0, Math.min(1, t));
    }

    const projX = Math.round((a.x_percent + t * dx) * 100) / 100;
    const projY = Math.round((a.y_percent + t * dy) * 100) / 100;
    const offRoadDist = Math.hypot(targetX - projX, targetY - projY);

    const distFromA = Math.hypot(projX - a.x_percent, projY - a.y_percent);
    const distFromB = Math.hypot(projX - b.x_percent, projY - b.y_percent);
    const totalViaA = aReach ? (rawDistMap.get(a.id) ?? Infinity) + distFromA : Infinity;
    const totalViaB = bReach ? (rawDistMap.get(b.id) ?? Infinity) + distFromB : Infinity;

    const useA = totalViaA <= totalViaB;
    const baseNode = useA ? a : b;
    const totalDrive = useA ? totalViaA : totalViaB;
    const partialDist = useA ? distFromA : distFromB;
    const isCaution =
      edge.status === "caution" || pinCautionEdgeIds.has(edge.id);

    const isBetter =
      !bestCandidate ||
      offRoadDist < bestCandidate.offRoadDistance - 0.15 ||
      (Math.abs(offRoadDist - bestCandidate.offRoadDistance) <= 0.15 &&
        totalDrive < bestCandidate.driveDistance);

    if (isBetter) {
      bestCandidate = {
        baseNodeId: baseNode.id,
        approachFromPoint:
          partialDist > 0.25
            ? { x: baseNode.x_percent, y: baseNode.y_percent }
            : null,
        dropOffPoint: { x: projX, y: projY },
        dropOffRoadName: edge.road_name,
        extraEdgeCaution: partialDist > 0.25 && isCaution,
        driveDistance: totalDrive,
        offRoadDistance: offRoadDist,
      };
    }
  }

  if (!bestCandidate) {
    // No open road edge is reachable from the clinic (e.g., clinic exit is blocked
    // or no road network is connected). Never draw a straight "by air" line from clinic.
    return empty;
  }

  const path = reconstruct(bestCandidate.baseNodeId);
  const roadNames = [...path.roadNames];
  if (
    bestCandidate.approachFromPoint &&
    roadNames[roadNames.length - 1] !== bestCandidate.dropOffRoadName
  ) {
    roadNames.push(bestCandidate.dropOffRoadName);
  }

  return {
    found: true,
    edgeIds: path.edgeIds,
    roadNames,
    approachFromPoint: bestCandidate.approachFromPoint,
    dropOffPoint: bestCandidate.dropOffPoint,
    dropOffRoadName: bestCandidate.dropOffRoadName,
    targetPoint: { x: targetX, y: targetY },
    targetLabel,
    driveDistance: bestCandidate.driveDistance,
    offRoadDistance: bestCandidate.offRoadDistance,
    hasCaution: path.hasCaution || bestCandidate.extraEdgeCaution,
    customRouteSegments: path.customRouteSegments.length > 0 ? path.customRouteSegments : undefined,
  };
}

/**
 * Formats normalized map distance into an approximate site drive time & distance label.
 * (Assumes ~12 meters per 1% map unit and 25 km/h ambulance site speed.)
 */
export function formatSiteMetrics(normalizedDistance: number): {
  meters: number;
  etaLabel: string;
} {
  const meters = Math.round(normalizedDistance * 12);
  const seconds = Math.max(20, Math.round(meters / (25000 / 3600)));
  if (seconds < 60) {
    return { meters, etaLabel: `~${seconds} sec` };
  }
  const mins = Math.ceil(seconds / 60);
  return { meters, etaLabel: `~${mins} min` };
}
