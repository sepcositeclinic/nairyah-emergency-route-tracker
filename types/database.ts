export type UserRole = "admin" | "safety" | "medical";

export type AccountStatus = "pending" | "approved" | "rejected";

export type NodeType = "intersection" | "zone" | "clinic";

export type RoadStatus = "open" | "closed" | "caution";

export type BlockSeverity = "closed" | "caution";

export type AppMode = "medical" | "safety" | "admin";

export interface RoutePoint {
  x: number;
  y: number;
}

export type EditorTool =
  | "select"
  | "add_intersection"
  | "add_zone"
  | "add_clinic"
  | "connect_road"
  | "split_road"
  | "delete";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  department?: string | null;
  role: UserRole;
  status: AccountStatus;
  is_main_admin?: boolean;
  created_at: string;
}

export interface SiteLayout {
  id: string;
  name: string;
  image_url: string;
  is_active: boolean;
  uploaded_by_email: string;
  created_at: string;
}

export interface MapNode {
  id: string;
  layout_id: string;
  x_percent: number;
  y_percent: number;
  label: string;
  full_name?: string | null;
  node_type: NodeType;
}

export interface RoadEdge {
  id: string;
  layout_id: string;
  from_node_id: string;
  to_node_id: string;
  road_name: string;
  status: RoadStatus;
  is_safety_recommended: boolean;
  reason: string | null;
  updated_by_email: string | null;
  updated_at: string;
}

export interface RoadBlockPin {
  id: string;
  layout_id: string;
  x_percent: number;
  y_percent: number;
  nearest_edge_id: string | null;
  road_name: string;
  severity: BlockSeverity;
  reason: string;
  created_by_email: string;
  created_at: string;
}

export interface RecommendedRoute {
  id: string;
  layout_id: string;
  blocked_edge_id: string | null;
  target_zone_node_id: string | null;
  edge_ids: string[];
  title?: string | null;
  waypoints?: RoutePoint[] | null;
  note: string | null;
  created_by_email: string;
  updated_at: string;
}

export interface ComputedRoute {
  found: boolean;
  nodeIds: string[];
  edgeIds: string[];
  totalDistance: number;
  hasCaution: boolean;
  roadNames: string[];
}

export interface AnyPointRoute {
  found: boolean;
  edgeIds: string[];
  roadNames: string[];
  /** Node where the final partial road segment begins (if dropOff is mid-segment) */
  approachFromPoint: RoutePoint | null;
  /** Exact nearest reachable point on an open road where ambulance stops */
  dropOffPoint: RoutePoint;
  dropOffRoadName: string;
  /** Exact destination point (either a marked place or any tapped point on map) */
  targetPoint: RoutePoint;
  targetLabel: string;
  driveDistance: number;
  offRoadDistance: number;
  hasCaution: boolean;
  /** Optional segments where automatic navigation travels along Safety-drawn alternative routes */
  customRouteSegments?: Array<{ from: RoutePoint; to: RoutePoint; label: string }>;
}

export interface ResolvedSafetyRoute {
  route: RecommendedRoute;
  edgeIds: string[];
  waypoints: RoutePoint[];
  hasBlockedEdge: boolean;
  roadNames: string[];
  totalDistance: number;
}

export type EmergencyAlertStatus = "active" | "acknowledged" | "resolved";

export interface EmergencyAlert {
  id: string;
  layout_id: string;
  x_percent: number;
  y_percent: number;
  location_name: string;
  emergency_type: string;
  note: string | null;
  status: EmergencyAlertStatus;
  created_by_email: string;
  acknowledged_by_email: string | null;
  created_at: string;
  updated_at: string;
}
