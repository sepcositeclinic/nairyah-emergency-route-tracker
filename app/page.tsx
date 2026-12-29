"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  Ban,
  Bell,
  BellOff,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Footprints,
  GitBranch,
  Globe,
  Layers,
  LogOut,
  MapPin,
  Moon,
  MousePointer2,
  Navigation,
  PlusCircle,
  RefreshCw,
  Route,
  Scissors,
  Search,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Stethoscope,
  Sun,
  Trash2,
  Undo2,
  UserCheck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import AuthScreen, {
  type LocalStaffRegistrationInput,
} from "@/components/AuthScreen";
import InstallGuideModal from "@/components/InstallGuideModal";
import LayoutManagerModal from "@/components/LayoutManagerModal";
import SiteMap from "@/components/SiteMap";
import UsersModal from "@/components/UsersModal";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import {
  DEMO_BLOCK_PINS,
  DEMO_EDGES,
  DEMO_EMERGENCY_ALERTS,
  DEMO_LAYOUT_ID_PDF,
  DEMO_LAYOUTS,
  DEMO_NODES,
  DEMO_PROFILES,
  DEMO_RECOMMENDED_ROUTES,
} from "@/lib/demoData";
import {
  UI_STRINGS,
  getSavedUiLang,
  saveUiLang,
  type UiLang,
} from "@/lib/i18n";
import {
  getFullLocationName,
  getSearchableLocationText,
  translateEtaLabel,
  translateLocationLabel,
  translatePresetText,
  translateRoadName,
  translateRoleLabel,
} from "@/lib/locationNames";
import {
  dispatchRemotePush,
  enableDevicePushNotifications,
  playRoadNotificationChime,
  showLocalDeviceNotification,
} from "@/lib/push";
import {
  findNearestRoadPoint,
  findRouteToAnyPoint,
  findShortestOpenRoute,
  formatSiteMetrics,
  polylineDistance,
  resolveSafetyRecommendedRoute,
  routesDiffer,
} from "@/lib/routing";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import type {
  AccountStatus,
  AppMode,
  BlockSeverity,
  EditorTool,
  EmergencyAlert,
  MapNode,
  Profile,
  RecommendedRoute,
  RoadBlockPin,
  RoadEdge,
  RoadStatus,
  RoutePoint,
  SiteLayout,
  UserRole,
} from "@/types/database";

const CLOSURE_REASON_PRESETS = [
  "Crane lifting operation",
  "Trench excavation",
  "Concrete pouring",
  "Heavy haulage / rigging",
  "Utility cable crossing",
  "Active work permit / barricade",
];

const EMERGENCY_TYPE_PRESETS = [
  "Medical Injury / Trauma",
  "Heat Exhaustion / Collapse",
  "Fall from Height",
  "Electrical Shock / Burn",
  "Fire / Rescue",
  "Vehicle / Crane Incident",
];

const LOCAL_STAFF_STORAGE_KEY = "nairayah_local_staff_accounts_v1";

interface StoredLocalStaff {
  profile: Profile;
  password: string;
}

function loadStoredLocalStaff(): StoredLocalStaff[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_STAFF_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredLocalStaff[]) : [];
  } catch {
    return [];
  }
}

function saveStoredLocalStaff(items: StoredLocalStaff[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_STAFF_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

function buildMergedDemoProfiles(): Profile[] {
  const stored = loadStoredLocalStaff().map((s) => s.profile);
  const map = new Map<string, Profile>();
  for (const p of DEMO_PROFILES) map.set(p.id, p);
  for (const p of stored) map.set(p.id, p);
  return Array.from(map.values());
}

interface UndoSnapshot {
  nodes: MapNode[];
  edges: RoadEdge[];
}

interface PendingBlockDraft {
  x: number;
  y: number;
  nearestEdgeId: string | null;
  roadName: string;
  snapped: boolean;
  severity: BlockSeverity;
  reason: string;
}

interface PendingEmergencyDraft {
  x: number;
  y: number;
  locationName: string;
  emergencyType: string;
  note: string;
}

const EMERGENCY_SIREN_MIN_DURATION_SEC = 65; // Sounds for at least 1 full minute until acknowledged

function formatAlarmTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

interface EmergencySirenController {
  ctx: AudioContext | null;
  intervalId: number | null;
  stopTimeoutId: number | null;
  activeOscillators: Set<OscillatorNode>;
}

const emergencySirenController: EmergencySirenController = {
  ctx: null,
  intervalId: null,
  stopTimeoutId: null,
  activeOscillators: new Set(),
};

function playSingleSirenCycle(ctx: AudioContext) {
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  const now = ctx.currentTime;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(2200, now);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.001, now);
  masterGain.gain.linearRampToValueAtTime(0.24, now + 0.04);
  masterGain.gain.setValueAtTime(0.24, now + 0.88);
  masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.98);

  filter.connect(masterGain);
  masterGain.connect(ctx.destination);

  // Classic dual-tone hi-lo emergency siren (960 Hz -> 680 Hz)
  const oscMain = ctx.createOscillator();
  oscMain.type = "sawtooth";
  oscMain.frequency.setValueAtTime(960, now);
  oscMain.frequency.setValueAtTime(960, now + 0.42);
  oscMain.frequency.linearRampToValueAtTime(680, now + 0.46);
  oscMain.frequency.setValueAtTime(680, now + 0.96);

  const oscHarmonic = ctx.createOscillator();
  oscHarmonic.type = "triangle";
  oscHarmonic.frequency.setValueAtTime(1920, now);
  oscHarmonic.frequency.setValueAtTime(1920, now + 0.42);
  oscHarmonic.frequency.linearRampToValueAtTime(1360, now + 0.46);
  oscHarmonic.frequency.setValueAtTime(1360, now + 0.96);

  const harmonicGain = ctx.createGain();
  harmonicGain.gain.setValueAtTime(0.18, now);

  oscMain.connect(filter);
  oscHarmonic.connect(harmonicGain);
  harmonicGain.connect(filter);

  emergencySirenController.activeOscillators.add(oscMain);
  emergencySirenController.activeOscillators.add(oscHarmonic);

  const cleanupOsc = (osc: OscillatorNode) => {
    emergencySirenController.activeOscillators.delete(osc);
  };
  oscMain.onended = () => cleanupOsc(oscMain);
  oscHarmonic.onended = () => cleanupOsc(oscHarmonic);

  oscMain.start(now);
  oscHarmonic.start(now);
  oscMain.stop(now + 1.0);
  oscHarmonic.stop(now + 1.0);
}

function stopEmergencySiren() {
  if (emergencySirenController.intervalId !== null) {
    window.clearInterval(emergencySirenController.intervalId);
    emergencySirenController.intervalId = null;
  }
  if (emergencySirenController.stopTimeoutId !== null) {
    window.clearTimeout(emergencySirenController.stopTimeoutId);
    emergencySirenController.stopTimeoutId = null;
  }
  emergencySirenController.activeOscillators.forEach((osc) => {
    try {
      osc.stop();
    } catch {
      // Already stopped
    }
  });
  emergencySirenController.activeOscillators.clear();
  if (emergencySirenController.ctx) {
    try {
      emergencySirenController.ctx.close();
    } catch {
      // Ignore close error
    }
    emergencySirenController.ctx = null;
  }
}

function resumeEmergencySirenContext() {
  if (
    emergencySirenController.ctx &&
    emergencySirenController.ctx.state === "suspended"
  ) {
    emergencySirenController.ctx.resume().catch(() => {});
  }
}

function startEmergencySiren(durationSec: number) {
  if (typeof window === "undefined" || durationSec <= 0) return;
  stopEmergencySiren();
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    emergencySirenController.ctx = ctx;

    playSingleSirenCycle(ctx);
    emergencySirenController.intervalId = window.setInterval(() => {
      if (emergencySirenController.ctx) {
        playSingleSirenCycle(emergencySirenController.ctx);
      }
    }, 1150);

    emergencySirenController.stopTimeoutId = window.setTimeout(() => {
      stopEmergencySiren();
    }, durationSec * 1000);
  } catch {
    // Browser autoplay policy may block audio before interaction
  }
}

export default function NairayahRoutesTrackerPage() {
  const pwa = usePwaInstall();

  // Auth & session state
  const [authChecked, setAuthChecked] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);

  // Core data state
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [layouts, setLayouts] = useState<SiteLayout[]>([]);
  const [allNodes, setAllNodes] = useState<MapNode[]>([]);
  const [allEdges, setAllEdges] = useState<RoadEdge[]>([]);
  const [allRecommendedRoutes, setAllRecommendedRoutes] = useState<
    RecommendedRoute[]
  >([]);
  const [allBlockPins, setAllBlockPins] = useState<RoadBlockPin[]>([]);
  const [allEmergencyAlerts, setAllEmergencyAlerts] = useState<
    EmergencyAlert[]
  >([]);

  // UI & mode state
  const [mode, setMode] = useState<AppMode>("medical");
  const [mobilePanelOpen, setMobilePanelOpen] = useState(false);
  const [isMobileLandscape, setIsMobileLandscape] = useState(false);
  const [isMapFullscreen, setIsMapFullscreen] = useState(false);
  const [uiTheme, setUiTheme] = useState<"light" | "dark">("light");
  const [uiLang, setUiLang] = useState<UiLang>("en");
  const t = UI_STRINGS[uiLang];
  const [zoneSearch, setZoneSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [activeRouteDisplay, setActiveRouteDisplay] = useState<
    "safety" | "auto"
  >("safety");

  // Emergency Alarm state (Safety/Admin trigger -> Auto-Alert + Auto-Route Medical Team)
  const [isTriggeringEmergency, setIsTriggeringEmergency] = useState(false);
  const [pendingEmergencyDraft, setPendingEmergencyDraft] =
    useState<PendingEmergencyDraft | null>(null);
  const [activeEmergencyId, setActiveEmergencyId] = useState<string | null>(
    null
  );
  const [minimizedAlarmId, setMinimizedAlarmId] = useState<string | null>(null);
  const [alarmSecondsLeft, setAlarmSecondsLeft] = useState(0);
  const [soundMuted, setSoundMuted] = useState(false);
  const seenAlertIdsRef = useRef<Set<string>>(new Set());

  // Go Anywhere (tap any spot on map) state
  const [isPickingAnyDestination, setIsPickingAnyDestination] = useState(false);
  const [customTargetPoint, setCustomTargetPoint] = useState<{
    x: number;
    y: number;
    label: string;
  } | null>(null);

  // Universal Feature 1: Drop Roadblock Anywhere
  const [isDroppingBlockPin, setIsDroppingBlockPin] = useState(false);
  const [pendingBlockDraft, setPendingBlockDraft] =
    useState<PendingBlockDraft | null>(null);

  // Universal Feature 2: Draw Alternative Route
  const [isDrawingAltRoute, setIsDrawingAltRoute] = useState(false);
  const [draftAltWaypoints, setDraftAltWaypoints] = useState<RoutePoint[]>([]);
  const [draftCustomAltTitle, setDraftCustomAltTitle] = useState("");
  const [draftCustomAltZoneId, setDraftCustomAltZoneId] = useState("");
  const [draftCustomAltNote, setDraftCustomAltNote] = useState("");

  // Universal Feature 3: Quick Add Junction (Safety & Admin)
  const [isAddingJunction, setIsAddingJunction] = useState(false);

  // Safety mode segment state
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [edgeStatusDraft, setEdgeStatusDraft] = useState<RoadStatus>("open");
  const [edgeReasonDraft, setEdgeReasonDraft] = useState("");
  const [justClosedEdgeId, setJustClosedEdgeId] = useState<string | null>(null);
  const [isPickingAlternate, setIsPickingAlternate] = useState(false);
  const [draftAltEdgeIds, setDraftAltEdgeIds] = useState<string[]>([]);
  const [draftAltZoneId, setDraftAltZoneId] = useState<string>("");
  const [draftAltNote, setDraftAltNote] = useState("");

  // Admin editor state
  const [editorTool, setEditorTool] = useState<EditorTool>("select");
  const [splitPartsCount, setSplitPartsCount] = useState<2 | 3 | 4>(2);
  const [isRestoringRoads, setIsRestoringRoads] = useState(false);
  const [connectFromNodeId, setConnectFromNodeId] = useState<string | null>(
    null
  );
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [editNodeShortName, setEditNodeShortName] = useState("");
  const [editNodeFullName, setEditNodeFullName] = useState("");
  const [adminAreaFilter, setAdminAreaFilter] = useState("");
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);
  const [showUsersModal, setShowUsersModal] = useState(false);
  const [showLayoutsModal, setShowLayoutsModal] = useState(false);
  const [isSeedingDefaultMap, setIsSeedingDefaultMap] = useState(false);
  const autoSeedAttemptedRef = useRef(false);
  const [toast, setToast] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const prevEdgeStatusRef = useRef<Map<string, RoadStatus> | null>(null);
  const prevPinIdsRef = useRef<Set<string> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  // Load & sync Light / Dark frosted-glass theme preference
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem("nairyah_ui_theme");
      if (saved === "dark" || saved === "light") {
        setUiTheme(saved);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("theme-light", uiTheme === "light");
    try {
      window.localStorage.setItem("nairyah_ui_theme", uiTheme);
    } catch {
      // Ignore storage write errors
    }
  }, [uiTheme]);

  const handleToggleTheme = useCallback(() => {
    setUiTheme((prev) => (prev === "light" ? "dark" : "light"));
  }, []);

  // Load & sync English / Chinese (中文) language preference
  useEffect(() => {
    setUiLang(getSavedUiLang());
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = uiLang === "zh" ? "zh-CN" : "en";
    }
    saveUiLang(uiLang);
  }, [uiLang]);

  const handleToggleLang = useCallback(() => {
    setUiLang((prev) => (prev === "en" ? "zh" : "en"));
  }, []);

  // Detect mobile landscape orientation for automatic full-screen map mode
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia(
      "(max-height: 540px) and (orientation: landscape)"
    );
    const updateOrientation = () => {
      const landscape =
        mq.matches ||
        (window.innerWidth > window.innerHeight && window.innerHeight <= 540);
      setIsMobileLandscape(landscape);
      if (landscape) {
        setMobilePanelOpen(false);
      }
    };
    updateOrientation();
    mq.addEventListener?.("change", updateOrientation);
    window.addEventListener("resize", updateOrientation);
    window.addEventListener("orientationchange", updateOrientation);
    return () => {
      mq.removeEventListener?.("change", updateOrientation);
      window.removeEventListener("resize", updateOrientation);
      window.removeEventListener("orientationchange", updateOrientation);
    };
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    setIsMapFullscreen((prev) => {
      const next = !prev;
      if (next) {
        setMobilePanelOpen(false);
        try {
          if (
            document.documentElement.requestFullscreen &&
            !document.fullscreenElement
          ) {
            document.documentElement
              .requestFullscreen()
              .then(() => {
                const orient = window.screen?.orientation as
                  | (ScreenOrientation & { lock?: (o: string) => Promise<void> })
                  | undefined;
                orient?.lock?.("landscape").catch(() => {});
              })
              .catch(() => {});
          }
        } catch {
          // Graceful CSS fullscreen fallback on iOS Safari
        }
      } else {
        try {
          const orient = window.screen?.orientation as
            | (ScreenOrientation & { unlock?: () => void })
            | undefined;
          orient?.unlock?.();
          if (document.fullscreenElement && document.exitFullscreen) {
            document.exitFullscreen().catch(() => {});
          }
        } catch {
          // Ignore exit errors
        }
      }
      return next;
    });
  }, []);

  const isImmersiveMap = isMapFullscreen || isMobileLandscape;

  // Load Supabase data for authenticated users
  const loadSupabaseData = useCallback(async (): Promise<SiteLayout[]> => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return [];

    const [layoutsRes, nodesRes, edgesRes, recRes, pinsRes, alertsRes, profRes] =
      await Promise.all([
        supabase
          .from("layouts")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase.from("map_nodes").select("*"),
        supabase.from("road_edges").select("*"),
        supabase.from("recommended_routes").select("*"),
        supabase
          .from("road_block_pins")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("emergency_alerts")
          .select("*")
          .order("created_at", { ascending: false }),
        supabase
          .from("profiles")
          .select("*")
          .order("created_at", { ascending: true }),
      ]);

    const loadedLayouts = (layoutsRes.data as SiteLayout[]) ?? [];
    if (layoutsRes.data) setLayouts(loadedLayouts);
    if (nodesRes.data) setAllNodes(nodesRes.data as MapNode[]);
    if (edgesRes.data) setAllEdges(edgesRes.data as RoadEdge[]);
    if (recRes.data)
      setAllRecommendedRoutes(recRes.data as RecommendedRoute[]);
    if (pinsRes.data) setAllBlockPins(pinsRes.data as RoadBlockPin[]);
    if (alertsRes.data)
      setAllEmergencyAlerts(alertsRes.data as EmergencyAlert[]);
    if (profRes.data) setProfiles(profRes.data as Profile[]);
    return loadedLayouts;
  }, []);

  // Seed the Nairyah EPC Master Layout + clean road network into an empty live Supabase database
  const seedDefaultLayoutToSupabase = useCallback(
    async (adminEmail: string) => {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;
      setIsSeedingDefaultMap(true);
      try {
        const { count } = await supabase
          .from("layouts")
          .select("id", { count: "exact", head: true });
        if ((count ?? 0) > 0) {
          await loadSupabaseData();
          return;
        }

        const defaultLayout =
          DEMO_LAYOUTS.find((l) => l.id === DEMO_LAYOUT_ID_PDF) ??
          DEMO_LAYOUTS[0];

        const { data: insertedLayout, error: layoutErr } = await supabase
          .from("layouts")
          .insert({
            name: defaultLayout.name,
            image_url: defaultLayout.image_url,
            is_active: true,
            uploaded_by_email: adminEmail,
          })
          .select("*")
          .single();

        if (layoutErr || !insertedLayout) {
          showToast(
            `Could not load default map: ${layoutErr?.message || "Unknown error"}`
          );
          return;
        }

        const layoutId = insertedLayout.id as string;
        const sourceNodes = DEMO_NODES.filter(
          (n) => n.layout_id === defaultLayout.id
        );
        const nodeIdMap = new Map<string, string>();
        const nodeRows = sourceNodes.map((n) => {
          const newId = crypto.randomUUID();
          nodeIdMap.set(n.id, newId);
          return {
            id: newId,
            layout_id: layoutId,
            x_percent: n.x_percent,
            y_percent: n.y_percent,
            label: n.label,
            full_name: n.full_name ?? null,
            node_type: n.node_type,
          };
        });

        if (nodeRows.length > 0) {
          const { error: nodesErr } = await supabase
            .from("map_nodes")
            .insert(nodeRows);
          if (nodesErr) {
            showToast(`Map loaded, but areas failed: ${nodesErr.message}`);
          }
        }

        const sourceEdges = DEMO_EDGES.filter(
          (e) => e.layout_id === defaultLayout.id
        );
        const edgeRows = sourceEdges
          .map((e) => {
            const fromId = nodeIdMap.get(e.from_node_id);
            const toId = nodeIdMap.get(e.to_node_id);
            if (!fromId || !toId) return null;
            return {
              id: crypto.randomUUID(),
              layout_id: layoutId,
              from_node_id: fromId,
              to_node_id: toId,
              road_name: e.road_name,
              status: "open" as RoadStatus,
              is_safety_recommended: false,
              reason: null,
              updated_by_email: null,
            };
          })
          .filter((row): row is NonNullable<typeof row> => row !== null);

        if (edgeRows.length > 0) {
          const { error: edgesErr } = await supabase
            .from("road_edges")
            .insert(edgeRows);
          if (edgesErr) {
            showToast(`Map loaded, but roads failed: ${edgesErr.message}`);
          }
        }

        await loadSupabaseData();
        showToast(
          "Nairyah EPC Master Layout & road network loaded into the live app!"
        );
      } finally {
        setIsSeedingDefaultMap(false);
      }
    },
    [loadSupabaseData, showToast]
  );

  const syncSupabaseProfile = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setProfiles(buildMergedDemoProfiles());
      setAuthChecked(true);
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setCurrentUser(null);
      setAuthChecked(true);
      return;
    }

    const { data: existingProfile } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    let activeProf: Profile;
    if (existingProfile) {
      const raw = existingProfile as Partial<Profile>;
      activeProf = {
        id: raw.id ?? user.id,
        email: raw.email ?? user.email ?? "",
        full_name: raw.full_name ?? null,
        department: raw.department ?? null,
        role: raw.role ?? "medical",
        status: raw.status ?? (raw.role === "admin" ? "approved" : "pending"),
        is_main_admin: Boolean(raw.is_main_admin),
        created_at: raw.created_at ?? new Date().toISOString(),
      };
    } else {
      const adminEmail = (
        process.env.NEXT_PUBLIC_ADMIN_EMAIL ?? ""
      ).toLowerCase();
      const isBootstrapAdmin =
        Boolean(adminEmail) &&
        (user.email ?? "").toLowerCase() === adminEmail;
      const requestedRole = user.user_metadata?.requested_role;
      const fallbackRole: UserRole = isBootstrapAdmin
        ? "admin"
        : requestedRole === "safety"
        ? "safety"
        : "medical";
      activeProf = {
        id: user.id,
        email: user.email ?? "",
        full_name:
          (user.user_metadata?.full_name as string) ||
          (user.user_metadata?.name as string) ||
          (user.email ?? "").split("@")[0],
        department: (user.user_metadata?.department as string) || null,
        role: fallbackRole,
        status: isBootstrapAdmin ? "approved" : "pending",
        is_main_admin: isBootstrapAdmin,
        created_at: new Date().toISOString(),
      };
      await supabase.from("profiles").upsert(activeProf);
    }

    setCurrentUser(activeProf);
    setMode(activeProf.role === "safety" ? "safety" : "medical");

    if (activeProf.status === "approved") {
      const loadedLayouts = await loadSupabaseData();
      if (
        activeProf.role === "admin" &&
        loadedLayouts.length === 0 &&
        !autoSeedAttemptedRef.current
      ) {
        autoSeedAttemptedRef.current = true;
        await seedDefaultLayoutToSupabase(activeProf.email);
      }
    }
    setAuthChecked(true);
  }, [loadSupabaseData, seedDefaultLayoutToSupabase]);

  // Initialize Supabase auth listener
  useEffect(() => {
    syncSupabaseProfile();
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    const { data: authListener } = supabase.auth.onAuthStateChange(() => {
      syncSupabaseProfile();
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [syncSupabaseProfile]);

  // Subscribe to Supabase Realtime updates (including profiles for instant admin approval unlock!)
  useEffect(() => {
    if (isDemoMode || !currentUser || !isSupabaseConfigured()) return;
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    // If staff member is waiting for Admin approval, listen directly to their profile row
    if (currentUser.status !== "approved") {
      const waitChannel = supabase
        .channel(`profile-approval-${currentUser.id}`)
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "profiles",
            filter: `id=eq.${currentUser.id}`,
          },
          () => {
            syncSupabaseProfile();
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(waitChannel);
      };
    }

    const channel = supabase
      .channel("nairayah-live-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profiles" },
        () => loadSupabaseData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "emergency_alerts" },
        () => loadSupabaseData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "road_edges" },
        () => loadSupabaseData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "road_block_pins" },
        () => loadSupabaseData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "recommended_routes" },
        () => loadSupabaseData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "map_nodes" },
        () => loadSupabaseData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "layouts" },
        () => loadSupabaseData()
      )
      .subscribe((status) => {
        setLiveConnected(status === "SUBSCRIBED");
      });

    return () => {
      supabase.removeChannel(channel);
      setLiveConnected(false);
    };
  }, [isDemoMode, currentUser, loadSupabaseData, syncSupabaseProfile]);

  const hydrateDemoWorkspace = useCallback((profile: Profile) => {
    setIsDemoMode(true);
    setLiveConnected(true);
    setCurrentUser(profile);
    setProfiles(buildMergedDemoProfiles());
    setLayouts(DEMO_LAYOUTS);
    setAllNodes(DEMO_NODES);
    setAllEdges(DEMO_EDGES);
    setAllRecommendedRoutes(DEMO_RECOMMENDED_ROUTES);
    setAllBlockPins(DEMO_BLOCK_PINS);
    setAllEmergencyAlerts(DEMO_EMERGENCY_ALERTS);
    setMode(profile.role === "safety" ? "safety" : "medical");
    const activePrefix = DEMO_LAYOUTS[0].id.slice(0, 8);
    setSelectedZoneId(`${activePrefix}-node-substation`);
    setCustomTargetPoint(null);
    setActiveEmergencyId(null);
    setActiveRouteDisplay("safety");
  }, []);

  // Enter Demo / Local Preview Mode
  const handleEnterDemo = (role: UserRole) => {
    const merged = buildMergedDemoProfiles();
    const profile =
      merged.find((p) => p.role === role && p.status === "approved") ??
      DEMO_PROFILES[0];
    hydrateDemoWorkspace(profile);
  };

  // Local Staff Self-Registration (works immediately even before Supabase is connected)
  const handleLocalRegisterStaff = (
    input: LocalStaffRegistrationInput
  ): { ok: true; profile: Profile } | { ok: false; error: string } => {
    const merged = buildMergedDemoProfiles();
    if (
      merged.some(
        (p) => p.email.toLowerCase() === input.email.trim().toLowerCase()
      )
    ) {
      return {
        ok: false,
        error: "An account with this email already exists. Please sign in instead.",
      };
    }
    const newProfile: Profile = {
      id: `local-staff-${Date.now()}`,
      email: input.email.trim().toLowerCase(),
      full_name: input.fullName.trim(),
      department: input.department,
      role: input.requestedRole,
      status: "pending",
      created_at: new Date().toISOString(),
    };
    const existing = loadStoredLocalStaff();
    saveStoredLocalStaff([
      ...existing,
      { profile: newProfile, password: input.password },
    ]);
    hydrateDemoWorkspace(newProfile);
    return { ok: true, profile: newProfile };
  };

  // Local Staff Sign-In
  const handleLocalSignInStaff = (
    email: string,
    password: string
  ): { ok: true; profile: Profile } | { ok: false; error: string } => {
    const stored = loadStoredLocalStaff();
    const found = stored.find(
      (s) => s.profile.email.toLowerCase() === email.trim().toLowerCase()
    );
    if (!found) {
      return {
        ok: false,
        error:
          "Account not found in local preview. Create a new staff account above or use Quick Demo below.",
      };
    }
    if (found.password !== password) {
      return { ok: false, error: "Incorrect password. Please try again." };
    }
    hydrateDemoWorkspace(found.profile);
    return { ok: true, profile: found.profile };
  };

  const handleSignOut = async () => {
    if (isDemoMode) {
      setIsDemoMode(false);
      setCurrentUser(null);
      setLiveConnected(false);
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (supabase) await supabase.auth.signOut();
    setCurrentUser(null);
  };

  // Active layout & filtered graph elements
  const activeLayout = useMemo(() => {
    return layouts.find((l) => l.is_active) ?? layouts[0] ?? null;
  }, [layouts]);

  const nodes = useMemo(
    () =>
      activeLayout
        ? allNodes.filter((n) => n.layout_id === activeLayout.id)
        : [],
    [allNodes, activeLayout]
  );

  const edges = useMemo(
    () =>
      activeLayout
        ? allEdges.filter((e) => e.layout_id === activeLayout.id)
        : [],
    [allEdges, activeLayout]
  );

  const recommendedRoutes = useMemo(
    () =>
      activeLayout
        ? allRecommendedRoutes.filter((r) => r.layout_id === activeLayout.id)
        : [],
    [allRecommendedRoutes, activeLayout]
  );

  const customAltRoutes = useMemo(
    () =>
      recommendedRoutes.filter(
        (r) => Array.isArray(r.waypoints) && r.waypoints.length >= 2
      ),
    [recommendedRoutes]
  );

  const blockPins = useMemo(
    () =>
      activeLayout
        ? allBlockPins.filter((p) => p.layout_id === activeLayout.id)
        : [],
    [allBlockPins, activeLayout]
  );

  const emergencyAlerts = useMemo(
    () =>
      activeLayout
        ? allEmergencyAlerts.filter(
            (a) => a.layout_id === activeLayout.id && a.status !== "resolved"
          )
        : [],
    [allEmergencyAlerts, activeLayout]
  );

  const unacknowledgedAlerts = useMemo(
    () => emergencyAlerts.filter((a) => a.status === "active"),
    [emergencyAlerts]
  );

  const primaryUnacknowledgedAlert = unacknowledgedAlerts[0] ?? null;

  // Emergency alarms (siren, flashing overlay, strobe banner, notifications)
  // go ONLY to the Medical Team and Admins — never to Site Safety accounts.
  const receivesEmergencyAlarm =
    currentUser?.role === "medical" || currentUser?.role === "admin";

  const activeEmergency = useMemo(
    () =>
      emergencyAlerts.find((a) => a.id === activeEmergencyId) ??
      primaryUnacknowledgedAlert ??
      emergencyAlerts[0] ??
      null,
    [emergencyAlerts, activeEmergencyId, primaryUnacknowledgedAlert]
  );

  const [liveClock, setLiveClock] = useState<string>("");
  const [liveDate, setLiveDate] = useState<string>("");
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setLiveDate(
        now.toLocaleDateString([], {
          weekday: "short",
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      );
      setLiveClock(
        now.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })
      );
    };
    updateClock();
    const timer = window.setInterval(updateClock, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // AUTO-NOTIFICATION + AUTO-ROUTE MAPPING whenever a new Emergency Alarm arrives (Medical & Admins only)
  useEffect(() => {
    const brandNew = emergencyAlerts.find(
      (a) => a.status === "active" && !seenAlertIdsRef.current.has(a.id)
    );
    if (!brandNew) return;

    seenAlertIdsRef.current.add(brandNew.id);
    if (!receivesEmergencyAlarm) return;

    // 1. Automatically lock emergency routing onto the exact emergency point & shortest open route
    setActiveEmergencyId(brandNew.id);
    setMinimizedAlarmId(null);
    setCustomTargetPoint(null);
    setSelectedZoneId(null);
    setActiveRouteDisplay("auto");
    setMobilePanelOpen(true);

    // 2. Device OS notification via Service Worker (works on mobile PWAs & desktop)
    showLocalDeviceNotification({
      kind: "emergency",
      title: `EMERGENCY ALARM: ${brandNew.location_name}`,
      body: `${brandNew.emergency_type}${
        brandNew.note ? ` — ${brandNew.note}` : ""
      } (Reported by ${brandNew.created_by_email})`,
      tag: `emergency-${brandNew.id}`,
    });

    showToast(
      `EMERGENCY ALARM at ${brandNew.location_name} — Siren sounding until acknowledged!`
    );
  }, [emergencyAlerts, receivesEmergencyAlarm, showToast]);

  // LIVE ROAD CLOSURE & REOPEN NOTIFICATIONS (normal notification chime + OS notification)
  useEffect(() => {
    if (!currentUser || currentUser.status !== "approved") return;

    // First load: seed baseline without firing notifications
    if (prevEdgeStatusRef.current === null) {
      if (edges.length > 0) {
        const baseline = new Map<string, RoadStatus>();
        for (const e of edges) baseline.set(e.id, e.status);
        prevEdgeStatusRef.current = baseline;
      }
      return;
    }

    const prevMap = prevEdgeStatusRef.current;
    const changedEdges: { edge: RoadEdge; prev: RoadStatus }[] = [];
    for (const e of edges) {
      const prevStatus = prevMap.get(e.id);
      if (prevStatus && prevStatus !== e.status) {
        changedEdges.push({ edge: e, prev: prevStatus });
      }
    }

    const nextMap = new Map<string, RoadStatus>();
    for (const e of edges) nextMap.set(e.id, e.status);
    prevEdgeStatusRef.current = nextMap;

    if (changedEdges.length === 0) return;

    // Summarize if multiple edges changed together (e.g., junction closure/reopen)
    const first = changedEdges[0].edge;
    const isReopened = first.status === "open";
    const isCaution = first.status === "caution";
    const actor = first.updated_by_email || "Safety Team";
    const countSuffix =
      changedEdges.length > 1 ? ` (+${changedEdges.length - 1} more)` : "";
    const title = isReopened
      ? `Road Reopened: ${first.road_name}${countSuffix}`
      : isCaution
      ? `Road Caution: ${first.road_name}${countSuffix}`
      : `Road Closed: ${first.road_name}${countSuffix}`;
    const body = isReopened
      ? `Reopened by ${actor}`
      : `${first.reason || "Blocked by Site Safety"} (${
          isCaution ? "Caution" : "Closed"
        } by ${actor})`;

    if (!soundMuted) {
      playRoadNotificationChime();
    }
    showLocalDeviceNotification({
      kind: isReopened ? "road_reopened" : "road_closure",
      title,
      body,
      tag: `road-${first.id}-${first.status}`,
    });
  }, [edges, currentUser, soundMuted]);

  // LIVE ROADBLOCK PIN NOTIFICATIONS (placed or cleared)
  useEffect(() => {
    if (!currentUser || currentUser.status !== "approved") return;

    if (prevPinIdsRef.current === null) {
      prevPinIdsRef.current = new Set(blockPins.map((p) => p.id));
      return;
    }

    const prevIds = prevPinIdsRef.current;
    const added = blockPins.find((p) => !prevIds.has(p.id));
    const removed = prevIds.size > blockPins.length && !added;
    prevPinIdsRef.current = new Set(blockPins.map((p) => p.id));

    if (added) {
      if (!soundMuted) playRoadNotificationChime();
      showLocalDeviceNotification({
        kind: "road_closure",
        title: `Roadblock Placed: ${added.road_name}`,
        body: `${added.reason} (By ${added.created_by_email})`,
        tag: `pin-${added.id}`,
      });
    } else if (removed) {
      if (!soundMuted) playRoadNotificationChime();
      showLocalDeviceNotification({
        kind: "road_reopened",
        title: "Roadblock Cleared — Road Reopened",
        body: "A roadblock pin was cleared on the site map.",
        tag: `pin-cleared-${Date.now()}`,
      });
    }
  }, [blockPins, currentUser, soundMuted]);

  // SYNC NOTIFICATION PERMISSION + AUTO-SUBSCRIBE TO WEB PUSH FOR CLOSED-APP ALERTS
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("Notification" in window)) {
      setNotifPermission("unsupported");
      return;
    }
    setNotifPermission(Notification.permission);

    if (
      currentUser &&
      currentUser.status === "approved" &&
      !isDemoMode &&
      Notification.permission === "granted"
    ) {
      enableDevicePushNotifications(
        currentUser.id,
        currentUser.role,
        getSupabaseBrowserClient(),
        false
      ).then((res) => {
        setNotifPermission(res.permission);
        setPushSubscribed(res.subscribedToServerPush);
      });
    }
  }, [currentUser, isDemoMode]);

  // WAKE UP EMERGENCY ALARM IF USER TAPPED A BACKGROUND PUSH NOTIFICATION
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === "NOTIFICATION_CLICK") {
        if (event.data.alertType === "emergency") {
          resumeEmergencySirenContext();
          setMobilePanelOpen(true);
        }
      }
    };
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleSwMessage);
    }
    return () => {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleSwMessage);
      }
    };
  }, []);

  const handleEnablePushAlerts = async () => {
    if (!currentUser) return;
    const res = await enableDevicePushNotifications(
      currentUser.id,
      currentUser.role,
      isDemoMode ? null : getSupabaseBrowserClient(),
      true
    );
    setNotifPermission(res.permission);
    setPushSubscribed(res.subscribedToServerPush);
    if (res.permission === "granted") {
      playRoadNotificationChime();
      showToast(
        res.subscribedToServerPush
          ? "Background push alerts enabled — you will be notified even when the app is closed!"
          : "Device notifications enabled for road closures and emergencies!"
      );
    } else if (res.permission === "denied") {
      showToast(
        "Notifications are blocked in browser settings — please allow notifications for this site."
      );
    }
  };

  // CONTINUOUS 1-MINUTE+ EMERGENCY SIREN LOOP until acknowledged, resolved, or muted (Medical & Admins only)
  useEffect(() => {
    if (!receivesEmergencyAlarm || !primaryUnacknowledgedAlert) {
      stopEmergencySiren();
      setAlarmSecondsLeft(0);
      return;
    }

    const createdMs = new Date(primaryUnacknowledgedAlert.created_at).getTime();
    const elapsedSec = Number.isFinite(createdMs)
      ? Math.max(0, Math.floor((Date.now() - createdMs) / 1000))
      : 0;
    const remainingSec = Math.max(
      EMERGENCY_SIREN_MIN_DURATION_SEC - elapsedSec,
      elapsedSec < EMERGENCY_SIREN_MIN_DURATION_SEC ? 1 : 0
    );

    setAlarmSecondsLeft(remainingSec);

    if (remainingSec <= 0 || soundMuted) {
      stopEmergencySiren();
    } else {
      startEmergencySiren(remainingSec);
    }

    const countdownInterval = window.setInterval(() => {
      setAlarmSecondsLeft((prev) => {
        if (prev <= 1) {
          stopEmergencySiren();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const unlockAudio = () => {
      if (!soundMuted) {
        resumeEmergencySirenContext();
      }
    };
    window.addEventListener("pointerdown", unlockAudio);
    window.addEventListener("keydown", unlockAudio);

    return () => {
      window.clearInterval(countdownInterval);
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      stopEmergencySiren();
    };
  }, [
    receivesEmergencyAlarm,
    primaryUnacknowledgedAlert?.id,
    primaryUnacknowledgedAlert?.created_at,
    soundMuted,
  ]);

  const clinicNode = useMemo(
    () => nodes.find((n) => n.node_type === "clinic") ?? null,
    [nodes]
  );

  const zoneNodes = useMemo(
    () =>
      nodes
        .filter((n) => n.node_type === "zone")
        .sort((a, b) => a.label.localeCompare(b.label)),
    [nodes]
  );

  // EVERY SINGLE NAMED POINT on the site (all zones + all road junctions/checkpoints + clinic)
  const allSearchablePoints = useMemo(
    () =>
      [...nodes].sort((a, b) => {
        if (a.node_type !== b.node_type) {
          const rank = { zone: 0, clinic: 1, intersection: 2 };
          return rank[a.node_type] - rank[b.node_type];
        }
        return a.label.localeCompare(b.label);
      }),
    [nodes]
  );

  const searchPopupMatches = useMemo(() => {
    const q = zoneSearch.trim().toLowerCase();
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    return allSearchablePoints.filter((n) => {
      const hay = getSearchableLocationText(n.label, n.full_name);
      return tokens.every((t) => hay.includes(t));
    });
  }, [allSearchablePoints, zoneSearch]);

  const filteredZones = useMemo(() => {
    const q = zoneSearch.trim().toLowerCase();
    if (!q) return zoneNodes;
    const tokens = q.split(/\s+/).filter(Boolean);
    return zoneNodes.filter((z) => {
      const hay = getSearchableLocationText(z.label, z.full_name);
      return tokens.every((t) => hay.includes(t));
    });
  }, [zoneNodes, zoneSearch]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedZoneId) ?? null,
    [nodes, selectedZoneId]
  );

  const getActorName = useCallback((user: Profile | null): string => {
    if (!user) return "Safety Team";
    const trimmed = user.full_name?.trim();
    return trimmed || user.email;
  }, []);

  const resolveActorName = useCallback(
    (raw: string | null | undefined, fallback: string): string => {
      if (!raw || !raw.trim()) return fallback;
      const trimmed = raw.trim();
      if (trimmed.includes("@")) {
        const match = profiles.find(
          (p) => p.email.toLowerCase() === trimmed.toLowerCase()
        );
        if (match?.full_name?.trim()) return match.full_name.trim();
      }
      return trimmed;
    },
    [profiles]
  );

  const closedEdges = useMemo(
    () => edges.filter((e) => e.status === "closed"),
    [edges]
  );

  const bulkSeededTimestamps = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of edges) {
      if (e.status === "open" && e.updated_by_email && e.updated_at) {
        const sec = e.updated_at.slice(0, 19);
        counts.set(sec, (counts.get(sec) ?? 0) + 1);
      }
    }
    const bulk = new Set<string>();
    counts.forEach((c, sec) => {
      if (c >= 10) bulk.add(sec);
    });
    return bulk;
  }, [edges]);

  const recentlyReopenedEdges = useMemo(() => {
    return edges
      .filter(
        (e) =>
          e.status === "open" &&
          Boolean(e.updated_by_email) &&
          !bulkSeededTimestamps.has((e.updated_at || "").slice(0, 19))
      )
      .sort(
        (a, b) =>
          new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      )
      .slice(0, 5);
  }, [edges, bulkSeededTimestamps]);

  // Unified Shortest Open Route (priority: Active Emergency Alarm -> Custom Go Anywhere -> Selected Site Point)
  const anyPointRoute = useMemo(() => {
    if (!clinicNode) return null;
    if (activeEmergencyId && activeEmergency) {
      return findRouteToAnyPoint(
        nodes,
        edges,
        clinicNode.id,
        activeEmergency.x_percent,
        activeEmergency.y_percent,
        `EMERGENCY: ${activeEmergency.location_name}`,
        { blockPins, customAltRoutes }
      );
    }
    if (customTargetPoint) {
      return findRouteToAnyPoint(
        nodes,
        edges,
        clinicNode.id,
        customTargetPoint.x,
        customTargetPoint.y,
        customTargetPoint.label,
        { blockPins, customAltRoutes }
      );
    }
    if (selectedNode) {
      // First compute exact road-graph shortest path so named areas route 100% by road
      const directRoad = findShortestOpenRoute(
        nodes,
        edges,
        clinicNode.id,
        selectedNode.id,
        { blockPins, customAltRoutes }
      );
      if (directRoad.found) {
        return {
          found: true,
          edgeIds: directRoad.edgeIds,
          roadNames: directRoad.roadNames,
          approachFromPoint: null,
          dropOffPoint: {
            x: selectedNode.x_percent,
            y: selectedNode.y_percent,
          },
          dropOffRoadName:
            directRoad.roadNames[directRoad.roadNames.length - 1] ??
            selectedNode.label,
          targetPoint: {
            x: selectedNode.x_percent,
            y: selectedNode.y_percent,
          },
          targetLabel: selectedNode.label,
          driveDistance: directRoad.totalDistance,
          offRoadDistance: 0,
          hasCaution: directRoad.hasCaution,
          customRouteSegments: directRoad.customRouteSegments,
        };
      }
      // Fallback only when all roads directly into that area are closed -> nearest open road drop-off
      return findRouteToAnyPoint(
        nodes,
        edges,
        clinicNode.id,
        selectedNode.x_percent,
        selectedNode.y_percent,
        selectedNode.label,
        { blockPins, customAltRoutes }
      );
    }
    return null;
  }, [
    clinicNode,
    activeEmergencyId,
    activeEmergency,
    customTargetPoint,
    selectedNode,
    nodes,
    edges,
    blockPins,
    customAltRoutes,
  ]);

  const safetyRoute = useMemo(() => {
    if (activeEmergencyId || customTargetPoint || !selectedZoneId) return null;
    return resolveSafetyRecommendedRoute(
      nodes,
      edges,
      recommendedRoutes,
      selectedZoneId,
      blockPins
    );
  }, [
    activeEmergencyId,
    customTargetPoint,
    nodes,
    edges,
    recommendedRoutes,
    selectedZoneId,
    blockPins,
  ]);

  const hasValidSafetyRoute = Boolean(
    safetyRoute &&
      !safetyRoute.hasBlockedEdge &&
      (safetyRoute.edgeIds.length > 0 || safetyRoute.waypoints.length >= 2)
  );

  const bothRoutesExistAndDiffer = useMemo(() => {
    if (
      activeEmergencyId ||
      customTargetPoint ||
      !anyPointRoute?.found ||
      !hasValidSafetyRoute ||
      !safetyRoute
    )
      return false;
    if (safetyRoute.waypoints.length >= 2) return true;
    return routesDiffer(anyPointRoute.edgeIds, safetyRoute.edgeIds);
  }, [
    activeEmergencyId,
    customTargetPoint,
    anyPointRoute,
    hasValidSafetyRoute,
    safetyRoute,
  ]);

  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) ?? null,
    [edges, selectedEdgeId]
  );

  // ============================================================================
  // EMERGENCY ALARM HANDLERS (Safety & Admin trigger -> Instant Medical Alert + Route)
  // ============================================================================
  const handleToggleTriggerEmergency = () => {
    if (
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "default"
    ) {
      Notification.requestPermission().catch(() => {});
    }
    setIsTriggeringEmergency((prev) => {
      const next = !prev;
      if (next) {
        setIsPickingAnyDestination(false);
        setIsDroppingBlockPin(false);
        setPendingBlockDraft(null);
        setIsDrawingAltRoute(false);
        setDraftAltWaypoints([]);
        setPendingEmergencyDraft(null);
        showToast("Tap the exact emergency spot on the map to raise an alarm.");
      } else {
        setPendingEmergencyDraft(null);
      }
      return next;
    });
  };

  const handleMapTriggerEmergency = (xPercent: number, yPercent: number) => {
    // Auto-identify the nearest complete-named location on the site!
    let nearestName = `Site Point (${Math.round(xPercent)}%, ${Math.round(
      yPercent
    )}%)`;
    let bestDist = Infinity;
    for (const n of nodes) {
      const d = Math.hypot(n.x_percent - xPercent, n.y_percent - yPercent);
      if (d < bestDist) {
        bestDist = d;
        nearestName = d <= 3.5 ? n.label : `Near ${n.label}`;
      }
    }

    setPendingEmergencyDraft({
      x: xPercent,
      y: yPercent,
      locationName: nearestName,
      emergencyType: EMERGENCY_TYPE_PRESETS[0],
      note: "",
    });
    setIsTriggeringEmergency(false);
  };

  const handleConfirmTriggerEmergency = async () => {
    if (!pendingEmergencyDraft || !activeLayout || !currentUser) return;
    const nowIso = new Date().toISOString();
    const newAlert: EmergencyAlert = {
      id: crypto.randomUUID(),
      layout_id: activeLayout.id,
      x_percent: pendingEmergencyDraft.x,
      y_percent: pendingEmergencyDraft.y,
      location_name:
        pendingEmergencyDraft.locationName.trim() || "Site Emergency Point",
      emergency_type: pendingEmergencyDraft.emergencyType,
      note: pendingEmergencyDraft.note.trim() || null,
      status: "active",
      created_by_email: getActorName(currentUser),
      acknowledged_by_email: null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    setAllEmergencyAlerts((prev) => [newAlert, ...prev]);

    if (!isDemoMode) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase.from("emergency_alerts").insert(newAlert);
        dispatchRemotePush(supabase, {
          type: "emergency",
          title: `EMERGENCY ALARM: ${newAlert.location_name}`,
          body: `${newAlert.emergency_type}${
            newAlert.note ? ` — ${newAlert.note}` : ""
          } (Reported by ${newAlert.created_by_email})`,
          tag: `emergency-${newAlert.id}`,
          targetRoles: ["medical", "admin"],
          senderUserId: currentUser.id,
        });
      }
    }

    setPendingEmergencyDraft(null);
    // Immediately switch to Emergency view if user is Admin so they see the auto-mapped shortest open route right away,
    // or show confirmation toast in Safety mode while Medical devices auto-route!
    if (mode !== "safety") {
      setMode("medical");
    }
    showToast(
      `EMERGENCY ALARM SENT for ${newAlert.location_name} — Medical Team notified & shortest open route mapped!`
    );
  };

  const handleFocusEmergency = (alert: EmergencyAlert) => {
    setMode("medical");
    setActiveEmergencyId(alert.id);
    setCustomTargetPoint(null);
    setSelectedZoneId(null);
    setActiveRouteDisplay("auto");
    setMobilePanelOpen(true);
  };

  const handleAcknowledgeEmergency = async (alertId: string) => {
    if (!currentUser) return;
    stopEmergencySiren();
    setAlarmSecondsLeft(0);
    if (minimizedAlarmId === alertId) {
      setMinimizedAlarmId(null);
    }
    const updatedAt = new Date().toISOString();
    setAllEmergencyAlerts((prev) =>
      prev.map((a) =>
        a.id === alertId
          ? {
              ...a,
              status: "acknowledged",
              acknowledged_by_email: getActorName(currentUser),
              updated_at: updatedAt,
            }
          : a
      )
    );
    if (!isDemoMode) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase
          .from("emergency_alerts")
          .update({
            status: "acknowledged",
            acknowledged_by_email: getActorName(currentUser),
            updated_at: updatedAt,
          })
          .eq("id", alertId);
      }
    }
    showToast(
      "Emergency alarm acknowledged — Siren stopped & ambulance dispatched!"
    );
  };

  const handleResolveEmergency = async (alertId: string) => {
    stopEmergencySiren();
    setAlarmSecondsLeft(0);
    if (minimizedAlarmId === alertId) {
      setMinimizedAlarmId(null);
    }
    const updatedAt = new Date().toISOString();
    setAllEmergencyAlerts((prev) =>
      prev.map((a) =>
        a.id === alertId
          ? { ...a, status: "resolved", updated_at: updatedAt }
          : a
      )
    );
    if (activeEmergencyId === alertId) {
      setActiveEmergencyId(null);
    }
    if (!isDemoMode) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase
          .from("emergency_alerts")
          .update({ status: "resolved", updated_at: updatedAt })
          .eq("id", alertId);
      }
    }
    showToast("Emergency alarm resolved and cleared.");
  };

  // ============================================================================
  // UNIVERSAL TOOL HANDLERS: GO ANYWHERE, DROP ROADBLOCK, DRAW ALTERNATIVE ROUTE
  // ============================================================================
  const handleSelectAnyPoint = (node: MapNode) => {
    setActiveEmergencyId(null);
    setCustomTargetPoint(null);
    setSelectedZoneId(node.id);
    setZoneSearch("");
    setSearchFocused(false);
    setIsPickingAnyDestination(false);
    setMobilePanelOpen(true);
  };

  const handleTogglePickAnyDestination = () => {
    setIsPickingAnyDestination((prev) => {
      const next = !prev;
      if (next) {
        setIsTriggeringEmergency(false);
        setPendingEmergencyDraft(null);
        setIsDroppingBlockPin(false);
        setPendingBlockDraft(null);
        setIsDrawingAltRoute(false);
        setDraftAltWaypoints([]);
        showToast("Tap anywhere on the map to route ambulance to nearest road.");
      }
      return next;
    });
  };

  const handleMapPickDestination = (xPercent: number, yPercent: number) => {
    setActiveEmergencyId(null);
    setCustomTargetPoint({
      x: xPercent,
      y: yPercent,
      label: `Custom Point (${Math.round(xPercent)}%, ${Math.round(yPercent)}%)`,
    });
    setSelectedZoneId(null);
    setIsPickingAnyDestination(false);
    setActiveRouteDisplay("auto");
    setMobilePanelOpen(true);
    showToast("Routed to nearest open road drop-off point.");
  };

  const handleToggleAddJunction = () => {
    setIsAddingJunction((prev) => {
      const next = !prev;
      if (next) {
        setIsTriggeringEmergency(false);
        setPendingEmergencyDraft(null);
        setIsPickingAnyDestination(false);
        setIsDroppingBlockPin(false);
        setPendingBlockDraft(null);
        setIsDrawingAltRoute(false);
        setDraftAltWaypoints([]);
        showToast("Tap any road or open space on the map to add a clickable Junction.");
      }
      return next;
    });
  };

  const handleToggleDropBlockPin = () => {
    setIsDroppingBlockPin((prev) => {
      const next = !prev;
      if (next) {
        setIsTriggeringEmergency(false);
        setPendingEmergencyDraft(null);
        setIsPickingAnyDestination(false);
        setIsDrawingAltRoute(false);
        setDraftAltWaypoints([]);
        setIsAddingJunction(false);
        setPendingBlockDraft(null);
        showToast("Tap any point on a road or area to drop a roadblock.");
      } else {
        setPendingBlockDraft(null);
      }
      return next;
    });
  };

  const handleMapDropBlockPin = (xPercent: number, yPercent: number) => {
    const snapped = findNearestRoadPoint(xPercent, yPercent, nodes, edges, 4.0);
    setPendingBlockDraft({
      x: snapped ? snapped.snappedX : xPercent,
      y: snapped ? snapped.snappedY : yPercent,
      nearestEdgeId: snapped ? snapped.edge.id : null,
      roadName: snapped
        ? snapped.edge.road_name
        : `Custom Area (${Math.round(xPercent)}%, ${Math.round(yPercent)}%)`,
      snapped: Boolean(snapped),
      severity: "closed",
      reason: "Active construction work / road blocked",
    });
    setIsDroppingBlockPin(false);
  };

  const handleConfirmSaveBlockPin = async () => {
    if (!pendingBlockDraft || !activeLayout || !currentUser) return;
    const newPin: RoadBlockPin = {
      id: crypto.randomUUID(),
      layout_id: activeLayout.id,
      x_percent: pendingBlockDraft.x,
      y_percent: pendingBlockDraft.y,
      nearest_edge_id: pendingBlockDraft.nearestEdgeId,
      road_name: pendingBlockDraft.roadName.trim() || "Site Roadblock Point",
      severity: pendingBlockDraft.severity,
      reason:
        pendingBlockDraft.reason.trim() || "Blocked due to active site work",
      created_by_email: getActorName(currentUser),
      created_at: new Date().toISOString(),
    };

    setAllBlockPins((prev) => [newPin, ...prev]);

    if (!isDemoMode) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase.from("road_block_pins").insert(newPin);
        dispatchRemotePush(supabase, {
          type: "road_closure",
          title: `Roadblock Placed: ${newPin.road_name}`,
          body: `${newPin.reason} (By ${newPin.created_by_email})`,
          tag: `pin-${newPin.id}`,
          targetRoles: ["medical", "safety", "admin"],
          senderUserId: currentUser.id,
        });
      }
    }

    setPendingBlockDraft(null);
    showToast(
      `Roadblock placed on ${newPin.road_name} by ${newPin.created_by_email} — routes updated live!`
    );
  };

  const handleDeleteBlockPin = async (pinId: string) => {
    const actor = getActorName(currentUser);
    const targetPin = allBlockPins.find((p) => p.id === pinId);
    setAllBlockPins((prev) => prev.filter((p) => p.id !== pinId));
    if (!isDemoMode) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase.from("road_block_pins").delete().eq("id", pinId);
        dispatchRemotePush(supabase, {
          type: "road_reopened",
          title: `Road Reopened: ${targetPin?.road_name || "Site Road"}`,
          body: `Roadblock cleared by ${actor}`,
          tag: `pin-cleared-${pinId}`,
          targetRoles: ["medical", "safety", "admin"],
          senderUserId: currentUser?.id,
        });
      }
    }
    showToast(`Roadblock cleared — road reopened by ${actor}!`);
  };

  const handleToggleDrawAltRoute = () => {
    setIsDrawingAltRoute((prev) => {
      const next = !prev;
      if (next) {
        setIsTriggeringEmergency(false);
        setPendingEmergencyDraft(null);
        setIsPickingAnyDestination(false);
        setIsDroppingBlockPin(false);
        setPendingBlockDraft(null);
        setDraftAltWaypoints([]);
        setDraftCustomAltTitle("");
        setDraftCustomAltZoneId(selectedZoneId ?? "");
        setDraftCustomAltNote("");
        showToast("Tap 2 or more points on the map to draw an alternative route.");
      } else {
        setDraftAltWaypoints([]);
      }
      return next;
    });
  };

  const handleMapAddAltWaypoint = (xPercent: number, yPercent: number) => {
    setDraftAltWaypoints((prev) => [...prev, { x: xPercent, y: yPercent }]);
  };

  const handleSaveCustomAltRoute = async () => {
    if (!activeLayout || !currentUser || draftAltWaypoints.length < 2) return;

    const newRec: RecommendedRoute = {
      id: crypto.randomUUID(),
      layout_id: activeLayout.id,
      blocked_edge_id: null,
      target_zone_node_id: draftCustomAltZoneId || null,
      edge_ids: [],
      title: draftCustomAltTitle.trim() || "Alternative Bypass Route",
      waypoints: draftAltWaypoints,
      note:
        draftCustomAltNote.trim() ||
        "Custom alternative route drawn for ambulance & site access",
      created_by_email: getActorName(currentUser),
      updated_at: new Date().toISOString(),
    };

    setAllRecommendedRoutes((prev) => [newRec, ...prev]);

    if (!isDemoMode) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase.from("recommended_routes").insert(newRec);
      }
    }

    setIsDrawingAltRoute(false);
    setDraftAltWaypoints([]);
    setDraftCustomAltTitle("");
    setDraftCustomAltNote("");
    showToast(`Alternative route "${newRec.title}" published live!`);
  };

  // ============================================================================
  // SAFETY WORKFLOW HANDLERS
  // ============================================================================
  const handleSelectEdgeForSafety = (edge: RoadEdge) => {
    setSelectedEdgeId(edge.id);
    setEdgeStatusDraft(edge.status);
    setEdgeReasonDraft(edge.reason ?? "");
    setJustClosedEdgeId(null);
    setMobilePanelOpen(true);
  };

  const handleSaveEdgeStatus = async () => {
    if (!selectedEdge || !currentUser) return;
    const updatedAt = new Date().toISOString();
    const actorName = getActorName(currentUser);
    const cleanedReason =
      edgeStatusDraft === "open" ? null : edgeReasonDraft.trim() || null;

    setAllEdges((prev) =>
      prev.map((e) =>
        e.id === selectedEdge.id
          ? {
              ...e,
              status: edgeStatusDraft,
              reason: cleanedReason,
              updated_by_email: actorName,
              updated_at: updatedAt,
            }
          : e
      )
    );

    if (!isDemoMode) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase
          .from("road_edges")
          .update({
            status: edgeStatusDraft,
            reason: cleanedReason,
            updated_by_email: actorName,
            updated_at: updatedAt,
          })
          .eq("id", selectedEdge.id);
        dispatchRemotePush(supabase, {
          type: edgeStatusDraft === "open" ? "road_reopened" : "road_closure",
          title:
            edgeStatusDraft === "open"
              ? `Road Reopened: ${selectedEdge.road_name}`
              : edgeStatusDraft === "caution"
              ? `Road Caution: ${selectedEdge.road_name}`
              : `Road Closed: ${selectedEdge.road_name}`,
          body:
            edgeStatusDraft === "open"
              ? `Reopened by ${actorName}`
              : `${cleanedReason || "Blocked by Site Safety"} (${
                  edgeStatusDraft === "caution" ? "Caution" : "Closed"
                } by ${actorName})`,
          tag: `edge-${selectedEdge.id}-${edgeStatusDraft}`,
          targetRoles: ["medical", "safety", "admin"],
          senderUserId: currentUser.id,
        });
      }
    }

    if (edgeStatusDraft === "closed") {
      setJustClosedEdgeId(selectedEdge.id);
      showToast(
        `${selectedEdge.road_name} marked CLOSED by ${actorName} — you can now add an alternate route.`
      );
    } else if (edgeStatusDraft === "open") {
      setJustClosedEdgeId(null);
      showToast(`${selectedEdge.road_name} REOPENED by ${actorName}.`);
    } else {
      setJustClosedEdgeId(null);
      showToast(
        `${selectedEdge.road_name} set to CAUTION by ${actorName}.`
      );
    }
  };

  const handleSetJunctionStatus = async (
    node: MapNode,
    status: RoadStatus,
    reason: string
  ) => {
    if (!currentUser) return;
    const connectedEdgeIds = edges
      .filter((e) => e.from_node_id === node.id || e.to_node_id === node.id)
      .map((e) => e.id);
    if (connectedEdgeIds.length === 0) return;

    const connectedSet = new Set(connectedEdgeIds);
    const updatedAt = new Date().toISOString();
    const actorName = getActorName(currentUser);
    const cleanedReason =
      status === "open"
        ? null
        : reason.trim() || `${node.label} ${status === "closed" ? "closed" : "caution"}`;

    setAllEdges((prev) =>
      prev.map((e) =>
        connectedSet.has(e.id)
          ? {
              ...e,
              status,
              reason: cleanedReason,
              updated_by_email: actorName,
              updated_at: updatedAt,
            }
          : e
      )
    );

    if (!isDemoMode) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase
          .from("road_edges")
          .update({
            status,
            reason: cleanedReason,
            updated_by_email: actorName,
            updated_at: updatedAt,
          })
          .in("id", connectedEdgeIds);
        dispatchRemotePush(supabase, {
          type: status === "open" ? "road_reopened" : "road_closure",
          title:
            status === "open"
              ? `Junction Reopened: ${node.label}`
              : status === "caution"
              ? `Junction Caution: ${node.label}`
              : `Junction Closed: ${node.label}`,
          body:
            status === "open"
              ? `Reopened by ${actorName}`
              : `${cleanedReason || "Blocked by Site Safety"} (${
                  status === "caution" ? "Caution" : "Closed"
                } by ${actorName})`,
          tag: `jct-${node.id}-${status}`,
          targetRoles: ["medical", "safety", "admin"],
          senderUserId: currentUser.id,
        });
      }
    }

    showToast(
      status === "closed"
        ? `${node.label} marked CLOSED by ${actorName} (${connectedEdgeIds.length} connected roads blocked).`
        : status === "caution"
        ? `${node.label} set to CAUTION by ${actorName}.`
        : `${node.label} REOPENED by ${actorName}.`
    );
  };

  const startPickingAlternate = (blockedId?: string | null) => {
    setIsPickingAlternate(true);
    setDraftAltEdgeIds([]);
    setDraftAltZoneId("");
    setDraftAltNote("");
    if (blockedId) setJustClosedEdgeId(blockedId);
    showToast("Tap open road segments on the map to build the alternate route.");
  };

  const handleToggleDraftAlternateEdge = (edge: RoadEdge) => {
    setDraftAltEdgeIds((prev) =>
      prev.includes(edge.id)
        ? prev.filter((id) => id !== edge.id)
        : [...prev, edge.id]
    );
  };

  const handleSaveRecommendedAlternate = async () => {
    if (!activeLayout || !currentUser || draftAltEdgeIds.length === 0) return;

    const newRec: RecommendedRoute = {
      id: crypto.randomUUID(),
      layout_id: activeLayout.id,
      blocked_edge_id: justClosedEdgeId,
      target_zone_node_id: draftAltZoneId || null,
      edge_ids: draftAltEdgeIds,
      title: "Safety Recommended Bypass",
      waypoints: null,
      note:
        draftAltNote.trim() ||
        "Safety-approved alternate corridor for emergency vehicles",
      created_by_email: getActorName(currentUser),
      updated_at: new Date().toISOString(),
    };

    setAllRecommendedRoutes((prev) => [newRec, ...prev]);

    if (!isDemoMode) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase.from("recommended_routes").insert(newRec);
      }
    }

    setIsPickingAlternate(false);
    setDraftAltEdgeIds([]);
    setDraftAltNote("");
    setJustClosedEdgeId(null);
    showToast("Safety-recommended alternate route published live!");
  };

  const handleDeleteRecommendedRoute = async (routeId: string) => {
    setAllRecommendedRoutes((prev) => prev.filter((r) => r.id !== routeId));
    if (!isDemoMode) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase.from("recommended_routes").delete().eq("id", routeId);
      }
    }
    showToast("Alternative route removed.");
  };

  // ============================================================================
  // ADMIN MAP EDITOR HANDLERS
  // ============================================================================
  const pushUndo = useCallback(() => {
    setUndoStack((prev) => [
      ...prev.slice(-14),
      { nodes: allNodes, edges: allEdges },
    ]);
  }, [allNodes, allEdges]);

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setAllNodes(last.nodes);
    setAllEdges(last.edges);
    setUndoStack((prev) => prev.slice(0, -1));
    showToast("Reverted last map edit.");
  };

  const handleMapAddNode = async (
    xPercent: number,
    yPercent: number,
    overrideNodeType?: "clinic" | "zone" | "intersection"
  ) => {
    if (!activeLayout) return;

    const nodeType =
      overrideNodeType ??
      (editorTool === "add_clinic"
        ? "clinic"
        : editorTool === "add_zone"
        ? "zone"
        : "intersection");

    const existingJunctionCount = nodes.filter(
      (n) => n.node_type === "intersection"
    ).length;

    const defaultLabel =
      nodeType === "clinic"
        ? "Site Medical Clinic (Main Office Area)"
        : nodeType === "zone"
        ? `Site Area ${zoneNodes.length + 1}`
        : `Junction ${existingJunctionCount + 1}`;

    const promptTitle =
      nodeType === "intersection"
        ? "Enter name for new Junction:"
        : `Enter complete name for ${nodeType}:`;

    const prompted = window.prompt(promptTitle, defaultLabel);
    if (prompted === null) return;
    const label = prompted.trim() || defaultLabel;

    pushUndo();

    if (nodeType === "clinic") {
      setAllNodes((prev) =>
        prev.map((n) =>
          n.layout_id === activeLayout.id && n.node_type === "clinic"
            ? { ...n, node_type: "intersection" }
            : n
        )
      );
      if (!isDemoMode) {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase
            .from("map_nodes")
            .update({ node_type: "intersection" })
            .eq("layout_id", activeLayout.id)
            .eq("node_type", "clinic");
        }
      }
    }

    // If adding a Junction near an existing road segment, snap onto that road
    // and split it into 2 connected segments so routing & junction closures work immediately.
    let snappedX = xPercent;
    let snappedY = yPercent;
    let hitEdge: RoadEdge | null = null;
    if (nodeType === "intersection") {
      const nodeLookup = new Map(nodes.map((n) => [n.id, n]));
      let bestDist = 2.6;
      for (const edge of edges) {
        const a = nodeLookup.get(edge.from_node_id);
        const b = nodeLookup.get(edge.to_node_id);
        if (!a || !b) continue;
        const dx = b.x_percent - a.x_percent;
        const dy = b.y_percent - a.y_percent;
        const lenSq = dx * dx + dy * dy;
        if (lenSq < 0.0001) continue;
        const t = Math.max(
          0.08,
          Math.min(0.92, ((xPercent - a.x_percent) * dx + (yPercent - a.y_percent) * dy) / lenSq)
        );
        const px = a.x_percent + t * dx;
        const py = a.y_percent + t * dy;
        const dist = Math.hypot(xPercent - px, yPercent - py);
        if (dist < bestDist) {
          bestDist = dist;
          snappedX = Math.round(px * 100) / 100;
          snappedY = Math.round(py * 100) / 100;
          hitEdge = edge;
        }
      }
    }

    const newNode: MapNode = {
      id: crypto.randomUUID(),
      layout_id: activeLayout.id,
      x_percent: snappedX,
      y_percent: snappedY,
      label,
      full_name:
        nodeType === "intersection"
          ? /junction/i.test(label)
            ? label
            : `${label} (Junction)`
          : null,
      node_type: nodeType,
    };

    if (hitEdge && currentUser) {
      const baseName = hitEdge.road_name.replace(/\s*\(Sec\s+\d+\/\d+\)$/i, "");
      const nowIso = new Date().toISOString();
      const edgeA: RoadEdge = {
        ...hitEdge,
        id: crypto.randomUUID(),
        from_node_id: hitEdge.from_node_id,
        to_node_id: newNode.id,
        road_name: `${baseName} (Sec 1/2)`,
        updated_by_email: hitEdge.updated_by_email || currentUser.email,
        updated_at: nowIso,
      };
      const edgeB: RoadEdge = {
        ...hitEdge,
        id: crypto.randomUUID(),
        from_node_id: newNode.id,
        to_node_id: hitEdge.to_node_id,
        road_name: `${baseName} (Sec 2/2)`,
        updated_by_email: hitEdge.updated_by_email || currentUser.email,
        updated_at: nowIso,
      };

      setAllNodes((prev) => [...prev, newNode]);
      setAllEdges((prev) => [
        ...prev.filter((e) => e.id !== hitEdge!.id),
        edgeA,
        edgeB,
      ]);

      if (!isDemoMode) {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase.from("map_nodes").insert(newNode);
          await supabase.from("road_edges").insert([edgeA, edgeB]);
          await supabase.from("road_edges").delete().eq("id", hitEdge.id);
        }
      }

      showToast(`Added ${label} on ${baseName}`);
      return;
    }

    setAllNodes((prev) => [...prev, newNode]);

    if (!isDemoMode) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase.from("map_nodes").insert(newNode);
      }
    }

    showToast(`Added ${label}`);
  };

  const handleMoveNode = async (
    nodeId: string,
    xPercent: number,
    yPercent: number
  ) => {
    setAllNodes((prev) =>
      prev.map((n) =>
        n.id === nodeId
          ? { ...n, x_percent: xPercent, y_percent: yPercent }
          : n
      )
    );
    if (!isDemoMode) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase
          .from("map_nodes")
          .update({ x_percent: xPercent, y_percent: yPercent })
          .eq("id", nodeId);
      }
    }
  };

  const handleStartEditNode = (node: MapNode) => {
    setEditingNodeId(node.id);
    setEditNodeShortName(node.label);
    setEditNodeFullName(getFullLocationName(node.label, node.full_name));
    setMobilePanelOpen(true);
  };

  const handleSaveNodeName = async () => {
    if (!editingNodeId || !currentUser) return;
    const cleanShort = editNodeShortName.trim();
    if (!cleanShort) {
      showToast("Short map name cannot be empty.");
      return;
    }
    const cleanFull = editNodeFullName.trim() || cleanShort;

    pushUndo();
    setAllNodes((prev) =>
      prev.map((n) =>
        n.id === editingNodeId
          ? { ...n, label: cleanShort, full_name: cleanFull }
          : n
      )
    );

    if (!isDemoMode) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        const { error } = await supabase
          .from("map_nodes")
          .update({ label: cleanShort, full_name: cleanFull })
          .eq("id", editingNodeId);
        if (error) {
          await supabase
            .from("map_nodes")
            .update({ label: cleanShort })
            .eq("id", editingNodeId);
        }
      }
    }

    setEditingNodeId(null);
    showToast(`Renamed location to "${cleanShort}"`);
  };

  const handleNodeClickAdmin = async (node: MapNode) => {
    if (!activeLayout || !currentUser) return;

    if (editorTool === "select") {
      handleStartEditNode(node);
      return;
    }

    if (editorTool === "delete") {
      pushUndo();
      setAllNodes((prev) => prev.filter((n) => n.id !== node.id));
      setAllEdges((prev) =>
        prev.filter(
          (e) => e.from_node_id !== node.id && e.to_node_id !== node.id
        )
      );
      if (!isDemoMode) {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase.from("map_nodes").delete().eq("id", node.id);
        }
      }
      showToast(`Deleted ${node.label}`);
      return;
    }

    if (editorTool === "connect_road") {
      if (!connectFromNodeId) {
        setConnectFromNodeId(node.id);
        return;
      }
      if (connectFromNodeId === node.id) {
        setConnectFromNodeId(null);
        return;
      }
      const fromNode = nodes.find((n) => n.id === connectFromNodeId);
      const defaultRoadName = fromNode
        ? `${fromNode.label} – ${node.label} Road`
        : `Road ${edges.length + 1}`;
      const roadName =
        window.prompt("Enter road segment name:", defaultRoadName)?.trim() ||
        defaultRoadName;

      pushUndo();

      const newEdge: RoadEdge = {
        id: crypto.randomUUID(),
        layout_id: activeLayout.id,
        from_node_id: connectFromNodeId,
        to_node_id: node.id,
        road_name: roadName,
        status: "open",
        is_safety_recommended: false,
        reason: null,
        updated_by_email: currentUser.email,
        updated_at: new Date().toISOString(),
      };

      setAllEdges((prev) => [...prev, newEdge]);
      setConnectFromNodeId(null);

      if (!isDemoMode) {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase.from("road_edges").insert(newEdge);
        }
      }

      showToast(`Connected road: ${roadName}`);
    }
  };

  const handleEdgeClickAdmin = async (edge: RoadEdge) => {
    if (editorTool === "split_road" && activeLayout && currentUser) {
      const a = nodes.find((n) => n.id === edge.from_node_id);
      const b = nodes.find((n) => n.id === edge.to_node_id);
      if (!a || !b) return;

      const parts = splitPartsCount;
      const baseName = edge.road_name.replace(/\s*\(Sec\s+\d+\/\d+\)$/i, "");
      const nowIso = new Date().toISOString();

      const newNodes: MapNode[] = [];
      const chainNodeIds: string[] = [a.id];
      for (let i = 1; i < parts; i++) {
        const frac = i / parts;
        const ptId = crypto.randomUUID();
        newNodes.push({
          id: ptId,
          layout_id: activeLayout.id,
          x_percent:
            Math.round((a.x_percent + frac * (b.x_percent - a.x_percent)) * 100) /
            100,
          y_percent:
            Math.round((a.y_percent + frac * (b.y_percent - a.y_percent)) * 100) /
            100,
          label: `${baseName} Pt ${i}`,
          full_name: null,
          node_type: "intersection",
        });
        chainNodeIds.push(ptId);
      }
      chainNodeIds.push(b.id);

      const newEdges: RoadEdge[] = [];
      const newEdgeIds: string[] = [];
      for (let i = 0; i < parts; i++) {
        const subId = crypto.randomUUID();
        newEdgeIds.push(subId);
        newEdges.push({
          ...edge,
          id: subId,
          from_node_id: chainNodeIds[i],
          to_node_id: chainNodeIds[i + 1],
          road_name: `${baseName} (Sec ${i + 1}/${parts})`,
          updated_by_email: edge.updated_by_email || currentUser.email,
          updated_at: nowIso,
        });
      }

      pushUndo();
      setAllNodes((prev) => [...prev, ...newNodes]);
      setAllEdges((prev) => [
        ...prev.filter((e) => e.id !== edge.id),
        ...newEdges,
      ]);
      setAllRecommendedRoutes((prev) =>
        prev.map((rec) => {
          const touchesEdge =
            rec.blocked_edge_id === edge.id || rec.edge_ids.includes(edge.id);
          if (!touchesEdge) return rec;
          return {
            ...rec,
            blocked_edge_id:
              rec.blocked_edge_id === edge.id
                ? newEdgeIds[0]
                : rec.blocked_edge_id,
            edge_ids: rec.edge_ids.flatMap((id) =>
              id === edge.id ? newEdgeIds : [id]
            ),
          };
        })
      );

      if (!isDemoMode) {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          const { error: nodeErr } = await supabase
            .from("map_nodes")
            .insert(newNodes);
          if (nodeErr) {
            showToast(`Could not split road: ${nodeErr.message}`);
            await loadSupabaseData();
            return;
          }
          const { error: edgeErr } = await supabase
            .from("road_edges")
            .insert(
              newEdges.map((ne) => ({
                id: ne.id,
                layout_id: ne.layout_id,
                from_node_id: ne.from_node_id,
                to_node_id: ne.to_node_id,
                road_name: ne.road_name,
                status: ne.status,
                is_safety_recommended: ne.is_safety_recommended,
                reason: ne.reason,
                updated_by_email: ne.updated_by_email,
              }))
            );
          if (edgeErr) {
            showToast(`Could not split road: ${edgeErr.message}`);
            await loadSupabaseData();
            return;
          }
          for (const rec of allRecommendedRoutes) {
            const touchesEdge =
              rec.blocked_edge_id === edge.id || rec.edge_ids.includes(edge.id);
            if (!touchesEdge) continue;
            await supabase
              .from("recommended_routes")
              .update({
                blocked_edge_id:
                  rec.blocked_edge_id === edge.id
                    ? newEdgeIds[0]
                    : rec.blocked_edge_id,
                edge_ids: rec.edge_ids.flatMap((id) =>
                  id === edge.id ? newEdgeIds : [id]
                ),
              })
              .eq("id", rec.id);
          }
          await supabase.from("road_edges").delete().eq("id", edge.id);
        }
      }

      showToast(
        uiLang === "zh"
          ? `已将路段拆分为 ${parts} 段：${translateRoadName(baseName, uiLang)}`
          : `Split ${baseName} into ${parts} sections`
      );
      return;
    }

    if (editorTool === "delete") {
      pushUndo();
      setAllEdges((prev) => prev.filter((e) => e.id !== edge.id));
      if (!isDemoMode) {
        const supabase = getSupabaseBrowserClient();
        if (supabase) {
          await supabase.from("road_edges").delete().eq("id", edge.id);
        }
      }
      showToast(`Deleted road: ${edge.road_name}`);
    }
  };

  // Restore the active layout's road network back to the original clean master layout
  const handleRestoreOriginalRoadNetwork = useCallback(async () => {
    if (!activeLayout || !currentUser || currentUser.role !== "admin") return;
    if (!window.confirm(t.restoreOriginalRoadsConfirm)) return;

    const sourceNodes = DEMO_NODES.filter(
      (n) => n.layout_id === DEMO_LAYOUT_ID_PDF
    );
    const sourceEdges = DEMO_EDGES.filter(
      (e) => e.layout_id === DEMO_LAYOUT_ID_PDF
    );

    const nodeIdMap = new Map<string, string>();
    const nowIso = new Date().toISOString();
    const freshNodes: MapNode[] = sourceNodes.map((n) => {
      const newId = crypto.randomUUID();
      nodeIdMap.set(n.id, newId);
      return {
        id: newId,
        layout_id: activeLayout.id,
        x_percent: n.x_percent,
        y_percent: n.y_percent,
        label: n.label,
        full_name: n.full_name ?? null,
        node_type: n.node_type,
      };
    });

    const freshEdges: RoadEdge[] = [];
    for (const e of sourceEdges) {
      const fromId = nodeIdMap.get(e.from_node_id);
      const toId = nodeIdMap.get(e.to_node_id);
      if (!fromId || !toId) continue;
      freshEdges.push({
        id: crypto.randomUUID(),
        layout_id: activeLayout.id,
        from_node_id: fromId,
        to_node_id: toId,
        road_name: e.road_name,
        status: "open",
        is_safety_recommended: false,
        reason: null,
        updated_by_email: null,
        updated_at: nowIso,
      });
    }

    if (isDemoMode) {
      pushUndo();
      setAllNodes((prev) => [
        ...prev.filter((n) => n.layout_id !== activeLayout.id),
        ...freshNodes,
      ]);
      setAllEdges((prev) => [
        ...prev.filter((e) => e.layout_id !== activeLayout.id),
        ...freshEdges,
      ]);
      setSelectedEdgeId(null);
      setSelectedZoneId(null);
      showToast(
        uiLang === "zh"
          ? "已恢复 Nairyah-1 原始路网。"
          : "Original Nairyah-1 road network restored."
      );
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    setIsRestoringRoads(true);
    try {
      const { error: delEdgesErr } = await supabase
        .from("road_edges")
        .delete()
        .eq("layout_id", activeLayout.id);
      if (delEdgesErr) {
        showToast(`Could not reset roads: ${delEdgesErr.message}`);
        return;
      }
      const { error: delNodesErr } = await supabase
        .from("map_nodes")
        .delete()
        .eq("layout_id", activeLayout.id);
      if (delNodesErr) {
        showToast(`Could not reset nodes: ${delNodesErr.message}`);
        return;
      }

      const { error: insNodesErr } = await supabase
        .from("map_nodes")
        .insert(freshNodes);
      if (insNodesErr) {
        showToast(`Could not restore nodes: ${insNodesErr.message}`);
        return;
      }

      const { error: insEdgesErr } = await supabase.from("road_edges").insert(
        freshEdges.map((e) => ({
          id: e.id,
          layout_id: e.layout_id,
          from_node_id: e.from_node_id,
          to_node_id: e.to_node_id,
          road_name: e.road_name,
          status: e.status,
          is_safety_recommended: e.is_safety_recommended,
          reason: e.reason,
          updated_by_email: e.updated_by_email,
        }))
      );
      if (insEdgesErr) {
        showToast(`Could not restore roads: ${insEdgesErr.message}`);
        return;
      }

      setSelectedEdgeId(null);
      setSelectedZoneId(null);
      await loadSupabaseData();
      showToast(
        uiLang === "zh"
          ? "已将实时数据库恢复为原始路网！"
          : "Live road network restored to original master layout!"
      );
    } finally {
      setIsRestoringRoads(false);
    }
  }, [
    activeLayout,
    currentUser,
    isDemoMode,
    loadSupabaseData,
    pushUndo,
    showToast,
    t.restoreOriginalRoadsConfirm,
    uiLang,
  ]);

  // Layout versioning & role management
  const handleActivateLayout = async (layoutId: string) => {
    setLayouts((prev) =>
      prev.map((l) => ({ ...l, is_active: l.id === layoutId }))
    );
    setSelectedZoneId(null);
    setCustomTargetPoint(null);
    setActiveEmergencyId(null);
    setSelectedEdgeId(null);

    if (!isDemoMode) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase
          .from("layouts")
          .update({ is_active: false })
          .neq("id", layoutId);
        await supabase
          .from("layouts")
          .update({ is_active: true })
          .eq("id", layoutId);
      }
    }
    showToast("Active site layout switched.");
  };

  const handleUploadLayout = async (name: string, file: File) => {
    if (!currentUser) return;
    let imageUrl = "";

    if (isDemoMode) {
      imageUrl = URL.createObjectURL(file);
    } else {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) throw new Error("Supabase not configured.");
      const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const { error: uploadError } = await supabase.storage
        .from("site-layouts")
        .upload(safeName, file, { upsert: false });
      if (uploadError) throw uploadError;
      const { data: pubData } = supabase.storage
        .from("site-layouts")
        .getPublicUrl(safeName);
      imageUrl = pubData.publicUrl;
    }

    const newLayout: SiteLayout = {
      id: crypto.randomUUID(),
      name,
      image_url: imageUrl,
      is_active: true,
      uploaded_by_email: currentUser.email,
      created_at: new Date().toISOString(),
    };

    setLayouts((prev) => [
      newLayout,
      ...prev.map((l) => ({ ...l, is_active: false })),
    ]);

    if (!isDemoMode) {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase
          .from("layouts")
          .update({ is_active: false })
          .neq("id", newLayout.id);
        await supabase.from("layouts").insert(newLayout);
      }
    }

    setSelectedZoneId(null);
    setCustomTargetPoint(null);
    setActiveEmergencyId(null);
    setShowLayoutsModal(false);
    showToast(`Uploaded and activated "${name}"`);
  };

  const handleUpdateUserRole = async (
    profileId: string,
    newRole: UserRole
  ) => {
    const target = profiles.find((p) => p.id === profileId);
    if (!target || !currentUser) return;
    if (target.is_main_admin) {
      showToast("Main Admin role is protected and cannot be changed.");
      return;
    }
    if (target.role === "admin" && !currentUser.is_main_admin) {
      showToast("Only the Main Admin can change another Admin's role.");
      return;
    }

    setProfiles((prev) =>
      prev.map((p) => (p.id === profileId ? { ...p, role: newRole } : p))
    );
    if (currentUser.id === profileId) {
      setCurrentUser((prev) => (prev ? { ...prev, role: newRole } : prev));
    }
    if (isDemoMode) {
      const stored = loadStoredLocalStaff();
      const idx = stored.findIndex((s) => s.profile.id === profileId);
      if (idx >= 0) {
        stored[idx] = {
          ...stored[idx],
          profile: { ...stored[idx].profile, role: newRole },
        };
        saveStoredLocalStaff(stored);
      }
    } else {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase
          .from("profiles")
          .update({ role: newRole })
          .eq("id", profileId);
      }
    }
    showToast("Staff role updated.");
  };

  const handleUpdateUserStatus = async (
    profileId: string,
    newStatus: AccountStatus,
    roleOverride?: UserRole
  ) => {
    const target = profiles.find((p) => p.id === profileId);
    if (!target || !currentUser) return;
    if (target.is_main_admin) {
      showToast("Main Admin account is protected and cannot be removed.");
      return;
    }
    if (
      target.role === "admin" &&
      target.status === "approved" &&
      newStatus !== "approved" &&
      !currentUser.is_main_admin
    ) {
      showToast("Only the Main Admin can remove another Admin.");
      return;
    }

    const nextRole = roleOverride ?? target.role ?? "medical";

    setProfiles((prev) =>
      prev.map((p) =>
        p.id === profileId ? { ...p, status: newStatus, role: nextRole } : p
      )
    );
    if (currentUser?.id === profileId) {
      setCurrentUser((prev) =>
        prev ? { ...prev, status: newStatus, role: nextRole } : prev
      );
    }

    if (isDemoMode) {
      const stored = loadStoredLocalStaff();
      const idx = stored.findIndex((s) => s.profile.id === profileId);
      if (idx >= 0) {
        stored[idx] = {
          ...stored[idx],
          profile: {
            ...stored[idx].profile,
            status: newStatus,
            role: nextRole,
          },
        };
        saveStoredLocalStaff(stored);
      }
    } else {
      const supabase = getSupabaseBrowserClient();
      if (supabase) {
        await supabase
          .from("profiles")
          .update({ status: newStatus, role: nextRole })
          .eq("id", profileId);
      }
    }

    const displayName = target?.full_name || target?.email || "Staff account";
    showToast(
      newStatus === "approved"
        ? `Approved ${displayName} (${nextRole.toUpperCase()} access granted).`
        : `Access revoked for ${displayName}.`
    );
  };

  const pendingProfilesCount = profiles.filter(
    (p) => p.status === "pending"
  ).length;

  // Loading & Auth Gate
  if (!authChecked) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-300 text-sm">
        {t.loadingApp}
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <AuthScreen
          onEnterDemo={handleEnterDemo}
          onLocalRegisterStaff={handleLocalRegisterStaff}
          onLocalSignInStaff={handleLocalSignInStaff}
          pendingCount={pendingProfilesCount}
          onTriggerInstall={pwa.triggerInstall}
          isInstalled={pwa.isInstalled}
          uiLang={uiLang}
          onToggleLang={handleToggleLang}
        />
        <InstallGuideModal
          open={pwa.showIosGuide}
          isIos={pwa.isIos}
          uiLang={uiLang}
          onClose={() => pwa.setShowIosGuide(false)}
        />
      </>
    );
  }

  // ADMIN APPROVAL GATE: Unapproved or Rejected staff cannot access the app
  if (currentUser.status !== "approved") {
    const isRejected = currentUser.status === "rejected";
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden">
        <div className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[560px] h-[560px] rounded-full bg-amber-500/10 blur-3xl" />
        <div className="w-full max-w-md relative z-10 bg-slate-900/95 border border-slate-800 rounded-2xl p-6 shadow-2xl text-center space-y-5">
          <div
            className={`inline-flex items-center justify-center w-16 h-16 rounded-2xl border ${
              isRejected
                ? "bg-red-600/20 border-red-500/40"
                : "bg-amber-500/20 border-amber-500/40"
            }`}
          >
            {isRejected ? (
              <Ban className="w-8 h-8 text-red-400" />
            ) : (
              <Clock className="w-8 h-8 text-amber-400 animate-pulse" />
            )}
          </div>

          <div className="space-y-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border ${
                isRejected
                  ? "bg-red-500/15 border-red-500/40 text-red-200"
                  : "bg-amber-500/15 border-amber-500/40 text-amber-200"
              }`}
            >
              {isRejected ? t.accessNotApproved : t.pendingAdminApproval}
            </span>
            <h1 className="text-xl font-extrabold text-white">
              {isRejected
                ? t.accountNoAccessTitle
                : t.waitingApprovalTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {isRejected ? t.rejectedDesc : t.pendingDesc}
            </p>
          </div>

          <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 text-left text-xs space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">{t.nameLabel}</span>
              <span className="font-semibold text-white truncate">
                {currentUser.full_name || currentUser.email.split("@")[0]}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">{t.emailLabel}</span>
              <span className="font-semibold text-slate-200 truncate">
                {currentUser.email}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-400">{t.requestedTeamLabel}</span>
              <span className="font-semibold text-sky-300 uppercase">
                {translateRoleLabel(currentUser.department || currentUser.role, uiLang)}
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            {!isRejected && (
              <button
                type="button"
                onClick={() => {
                  if (isDemoMode) {
                    const stored = loadStoredLocalStaff();
                    const fresh = stored.find(
                      (s) => s.profile.id === currentUser.id
                    );
                    if (fresh && fresh.profile.status === "approved") {
                      hydrateDemoWorkspace(fresh.profile);
                    }
                  } else {
                    syncSupabaseProfile();
                  }
                }}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {t.checkApprovalStatus}
              </button>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              {t.signOut}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const canUseSafety =
    currentUser.role === "safety" || currentUser.role === "admin";
  const canUseAdmin = currentUser.role === "admin";

  const activeTargetLabel =
    activeEmergencyId && activeEmergency
      ? `${t.emergencyPrefix} ${translateLocationLabel(activeEmergency.location_name, uiLang)}`
      : customTargetPoint?.label
      ? translateLocationLabel(customTargetPoint.label, uiLang)
      : selectedNode?.label
      ? translateLocationLabel(selectedNode.label, uiLang)
      : null;

  const activeMetrics =
    !activeEmergencyId &&
    !customTargetPoint &&
    activeRouteDisplay === "safety" &&
    hasValidSafetyRoute &&
    safetyRoute
      ? formatSiteMetrics(safetyRoute.totalDistance)
      : anyPointRoute?.found
      ? formatSiteMetrics(anyPointRoute.driveDistance)
      : null;

  const offRoadMeters =
    anyPointRoute?.found && anyPointRoute.offRoadDistance > 0.5
      ? Math.max(8, Math.round(anyPointRoute.offRoadDistance * 12))
      : 0;

  return (
    <div className="h-[100dvh] w-screen cmd-bg text-slate-100 flex flex-col overflow-hidden">
      {/* =====================================================================
          TOP HEADER BAR (COMMAND CENTER DESIGN — HIDDEN IN IMMERSIVE LANDSCAPE/FULLSCREEN)
         ===================================================================== */}
      {!isImmersiveMap && (
      <header className="shrink-0 cmd-header backdrop-blur-md px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 z-30">
        <div className="flex items-center gap-3 min-w-0">
          {/* Shield + Medical Cross Emblem */}
          <div className="relative w-10 h-10 rounded-2xl bg-gradient-to-br from-[#2563eb] via-[#1d4ed8] to-[#1e40af] flex items-center justify-center shrink-0 shadow-[0_6px_18px_rgba(37,99,235,0.42)] border border-blue-300/60">
            <svg
              viewBox="0 0 24 24"
              className="w-6 h-6 text-white drop-shadow"
              fill="none"
            >
              <path
                d="M12 2L4 5.5V11.2C4 16.5 7.4 21.3 12 22.8C16.6 21.3 20 16.5 20 11.2V5.5L12 2Z"
                fill="rgba(255,255,255,0.18)"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinejoin="round"
              />
              <path
                d="M12 7.5V16.5M7.5 12H16.5"
                stroke="currentColor"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
                {t.appTitle}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                  uiTheme === "light"
                    ? "bg-emerald-500 text-white shadow-[0_4px_12px_rgba(16,185,129,0.35)]"
                    : "bg-emerald-950/85 border border-emerald-400/55 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.28)]"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    liveConnected
                      ? uiTheme === "light"
                        ? "bg-white animate-pulse"
                        : "bg-emerald-400 animate-pulse shadow-[0_0_8px_#34d399]"
                      : "bg-amber-300"
                  }`}
                />
                {isDemoMode
                  ? t.live
                  : liveConnected
                  ? t.live
                  : t.syncing}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-sky-200/80 truncate">
              <span className="font-semibold text-sky-300 truncate">{t.preparedBy}</span>
              <span className="hidden lg:inline text-sky-300/70 border-l border-sky-500/25 pl-2">{t.tagline}</span>
              {liveClock && (
                <span className="hidden xl:inline-flex items-center gap-1 text-slate-300/80 border-l border-sky-500/25 pl-2 tabular-nums">
                  <Clock className="w-3 h-3 text-sky-400" />
                  <span>{liveDate}</span>
                  <span className="font-bold text-white">{liveClock}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Center: Floating Pill Mode Switcher */}
        <div
          className={`flex items-center gap-1.5 p-1.5 rounded-full transition-all ${
            uiTheme === "light"
              ? "bg-white/95 border border-sky-200/90 shadow-[0_6px_24px_rgba(30,64,175,0.12)]"
              : "bg-[#040c1f]/90 border border-sky-500/25 shadow-inner"
          }`}
        >
          <button
            type="button"
            onClick={() => {
              setMode("medical");
              setIsPickingAlternate(false);
            }}
            className={`flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
              mode === "medical"
                ? "bg-gradient-to-r from-[#f43f5e] to-[#dc2626] !text-white shadow-[0_6px_16px_rgba(225,29,72,0.35)]"
                : uiTheme === "light"
                ? "text-slate-700 hover:bg-slate-100"
                : "text-slate-300 hover:text-white hover:bg-sky-500/10"
            }`}
          >
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center ${
                mode === "medical"
                  ? "bg-white/20 text-white"
                  : "bg-rose-500 text-white"
              }`}
            >
              <Siren className="w-3.5 h-3.5" />
            </span>
            <span>{t.emergency}</span>
            {emergencyAlerts.length > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-rose-600 text-[10px] font-black !text-white animate-pulse">
                {emergencyAlerts.length}
              </span>
            )}
          </button>

          {canUseSafety && (
            <button
              type="button"
              onClick={() => {
                setMode("safety");
                setIsPickingAnyDestination(false);
              }}
              className={`flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
                mode === "safety"
                  ? "bg-gradient-to-r from-[#2563eb] to-[#1d4ed8] !text-white shadow-[0_6px_16px_rgba(37,99,235,0.38)]"
                  : uiTheme === "light"
                  ? "text-slate-700 hover:bg-slate-100"
                  : "text-slate-300 hover:text-white hover:bg-sky-500/10"
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center ${
                  mode === "safety"
                    ? "bg-white/20 text-white"
                    : "bg-blue-600 text-white"
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
              </span>
              <span>{t.safety}</span>
            </button>
          )}

          {canUseAdmin && (
            <button
              type="button"
              onClick={() => {
                setMode("admin");
                setIsPickingAlternate(false);
                setIsPickingAnyDestination(false);
              }}
              className={`flex items-center gap-2 pl-2 pr-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer ${
                mode === "admin"
                  ? "bg-gradient-to-r from-[#4f46e5] to-[#3730a3] !text-white shadow-[0_6px_16px_rgba(79,70,229,0.38)]"
                  : uiTheme === "light"
                  ? "text-slate-700 hover:bg-slate-100"
                  : "text-slate-300 hover:text-white hover:bg-sky-500/10"
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center ${
                  mode === "admin"
                    ? "bg-white/20 text-white"
                    : "bg-slate-700 text-white"
                }`}
              >
                <UserCog className="w-3.5 h-3.5" />
              </span>
              <span>{t.admin}</span>
            </button>
          )}
        </div>

        {/* Right: Pill Controls + User Badge + Sign Out */}
        <div className="flex items-center gap-2">
          {canUseAdmin && (
            <button
              type="button"
              onClick={() => setShowUsersModal(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold transition cursor-pointer ${
                pendingProfilesCount > 0
                  ? "bg-amber-500 border-amber-400 !text-white shadow-md animate-pulse"
                  : uiTheme === "light"
                  ? "bg-white/95 hover:bg-white border-sky-200/90 text-slate-700 shadow-sm"
                  : "bg-slate-800 border-slate-700 text-slate-200 hover:text-white"
              }`}
              title={t.approvals}
            >
              <UserCheck
                className={`w-3.5 h-3.5 ${
                  pendingProfilesCount > 0
                    ? "text-white"
                    : uiTheme === "light"
                    ? "text-blue-600"
                    : "text-amber-300"
                }`}
              />
              <span className="hidden sm:inline">{t.approvals}</span>
              {pendingProfilesCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-white text-amber-700 text-[10px] font-black">
                  {pendingProfilesCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleLang}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-extrabold transition cursor-pointer ${
              uiTheme === "light"
                ? "bg-white/95 hover:bg-white border-sky-200/90 text-slate-700 shadow-sm"
                : "bg-slate-800 border-slate-700 text-slate-200 hover:text-white"
            }`}
            title={t.switchLangTitle}
          >
            <Globe className={`w-3.5 h-3.5 ${uiTheme === "light" ? "text-blue-600" : "text-sky-400"}`} />
            <span>{t.langToggleLabel}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleTheme}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-extrabold transition cursor-pointer ${
              uiTheme === "light"
                ? "bg-white/95 hover:bg-white border-sky-200/90 text-slate-700 shadow-sm"
                : "bg-slate-800 border-slate-700 text-slate-200 hover:text-white"
            }`}
            title={uiTheme === "light" ? t.switchToDark : t.switchToLight}
          >
            {uiTheme === "light" ? (
              <Moon className="w-3.5 h-3.5 text-indigo-600" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span className="hidden sm:inline">
              {uiTheme === "light" ? t.darkMode : t.lightMode}
            </span>
          </button>

          {notifPermission !== "granted" && notifPermission !== "unsupported" && (
            <button
              type="button"
              onClick={handleEnablePushAlerts}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500 hover:bg-amber-400 border border-amber-300 text-xs font-extrabold !text-white shadow-sm transition cursor-pointer"
              title={t.enableAlertsBtn}
            >
              <Bell className="w-3.5 h-3.5 text-white animate-pulse" />
              <span className="hidden sm:inline">{t.enableAlertsBtn}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSoundMuted((v) => !v)}
            className={`relative p-2 rounded-full border transition cursor-pointer ${
              soundMuted
                ? uiTheme === "light"
                  ? "bg-slate-100 border-slate-200 text-slate-400"
                  : "bg-slate-900 border-slate-800 text-slate-500"
                : uiTheme === "light"
                ? "bg-white/95 hover:bg-white border-sky-200/90 text-slate-700 shadow-sm"
                : "bg-slate-800 border-slate-700 text-amber-300 hover:text-white"
            }`}
            title={soundMuted ? t.soundMuted : t.soundActive}
          >
            {soundMuted ? (
              <BellOff className="w-4 h-4" />
            ) : (
              <Bell className="w-4 h-4" />
            )}
            {notifPermission === "granted" && !soundMuted && (
              <span
                className={`absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-white ${
                  pushSubscribed ? "bg-emerald-500" : "bg-sky-500"
                }`}
              />
            )}
          </button>

          {!pwa.isInstalled && !pwa.dismissed && (
            <div className="flex items-center rounded-full bg-rose-500/15 border border-rose-400/40 overflow-hidden">
              <button
                type="button"
                onClick={pwa.triggerInstall}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-red-200 hover:bg-rose-500/20 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-rose-500" />
                <span className="hidden sm:inline">{t.addToHome}</span>
                <span className="sm:hidden">{t.installShort}</span>
              </button>
              <button
                type="button"
                onClick={() => pwa.setDismissed(true)}
                className="px-2 py-1.5 text-rose-400 hover:text-rose-600 cursor-pointer"
                aria-label="Dismiss install banner"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}

          <div
            className={`hidden md:flex items-center gap-2 pl-3 pr-1.5 py-1 rounded-full border ${
              uiTheme === "light"
                ? "bg-white/95 border-sky-200/90 shadow-sm"
                : "bg-[#061128]/90 border-sky-400/30 shadow-[0_0_12px_rgba(56,189,248,0.12)]"
            }`}
          >
            <span className="text-xs font-semibold text-slate-100 max-w-[155px] truncate">
              {currentUser.email}
            </span>
            <span className="w-7 h-7 rounded-full bg-gradient-to-br from-[#2563eb] to-[#1e40af] !text-white text-xs font-black flex items-center justify-center shadow-sm uppercase">
              {(currentUser.full_name || currentUser.email || "U").charAt(0)}
            </span>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className={`p-2 rounded-full border transition cursor-pointer ${
              uiTheme === "light"
                ? "bg-white/95 hover:bg-rose-50 border-sky-200/90 text-slate-600 hover:text-rose-600 shadow-sm"
                : "bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300 hover:text-white"
            }`}
            title={t.signOut}
            aria-label={t.signOut}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>
      )}

      {/* =====================================================================
          FLASHING EMERGENCY SCREEN PERIMETER BORDER (MEDICAL & ADMINS ONLY)
         ===================================================================== */}
      {receivesEmergencyAlarm && unacknowledgedAlerts.length > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-40 animate-emergency-border"
        />
      )}

      {/* =====================================================================
          HIGH-VISIBILITY EMERGENCY ALARM OVERLAY CARD (MEDICAL & ADMINS ONLY)
         ===================================================================== */}
      {receivesEmergencyAlarm &&
        primaryUnacknowledgedAlert &&
        minimizedAlarmId !== primaryUnacknowledgedAlert.id && (
          <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
            <div className="w-full max-w-lg max-h-[calc(100dvh-16px)] overflow-y-auto rounded-3xl border-2 border-red-400 shadow-2xl shadow-red-950/90 bg-slate-950 text-white">
              {/* Strobe & Hazard Header */}
              <div className="animate-emergency-strobe emergency-hazard-stripes px-5 py-4 border-b-2 border-amber-300/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg animate-bounce shrink-0">
                    <Siren className="w-7 h-7" />
                  </div>
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-[0.2em] text-amber-200">
                      {t.siteEmergencySirenActive}
                    </p>
                    <h2 className="text-lg sm:text-xl font-black uppercase tracking-wide text-white leading-tight">
                      {t.emergencyAlarm}
                    </h2>
                  </div>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-black/55 border border-amber-300/70 text-right shrink-0">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-amber-300">
                    {soundMuted ? t.sirenMuted : t.sirenSounding}
                  </p>
                  <p className="text-base font-mono font-black text-white tabular-nums">
                    {formatAlarmTimer(alarmSecondsLeft)}
                  </p>
                </div>
              </div>

              {/* Incident Details */}
              <div className="p-5 space-y-4">
                <div className="rounded-2xl bg-red-950/60 border border-red-500/50 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-red-300">
                      {t.incidentLocation}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-extrabold uppercase">
                      {translatePresetText(primaryUnacknowledgedAlert.emergency_type, uiLang)}
                    </span>
                  </div>
                  <p className="text-xl font-black text-white leading-snug">
                    {translateLocationLabel(primaryUnacknowledgedAlert.location_name, uiLang)}
                  </p>
                  {primaryUnacknowledgedAlert.note && (
                    <p className="text-xs text-rose-100 bg-black/30 rounded-xl px-3 py-2 border border-red-500/30">
                      {primaryUnacknowledgedAlert.note}
                    </p>
                  )}
                  <p className="text-[11px] text-slate-300 flex items-center gap-1.5 pt-1">
                    <Clock className="w-3.5 h-3.5 text-amber-300" />
                    {t.reportedBy} {resolveActorName(primaryUnacknowledgedAlert.created_by_email, t.safety)} {t.atTime}{" "}
                    {new Date(
                      primaryUnacknowledgedAlert.created_at
                    ).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>

                {/* Primary Actions */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleAcknowledgeEmergency(primaryUnacknowledgedAlert.id)
                    }
                    className="w-full py-3.5 px-4 rounded-2xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-black text-sm sm:text-base uppercase tracking-wide flex items-center justify-center gap-2 shadow-lg shadow-amber-500/30 transition cursor-pointer"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                    {t.acknowledgeAndStop}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMinimizedAlarmId(primaryUnacknowledgedAlert.id);
                      handleFocusEmergency(primaryUnacknowledgedAlert);
                    }}
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Navigation className="w-4 h-4 text-emerald-400" />
                    {t.viewRouteKeepAlarm}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

      {/* =====================================================================
          LIVE EMERGENCY ALARM NOTIFICATION BANNER (MEDICAL & ADMINS ONLY)
         ===================================================================== */}
      {receivesEmergencyAlarm && emergencyAlerts.length > 0 && activeEmergency && (
        <div
          className={`shrink-0 text-white px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-xl z-30 ${
            activeEmergency.status === "active"
              ? "animate-emergency-strobe emergency-hazard-stripes border-b-2 border-amber-300"
              : "bg-gradient-to-r from-rose-900 via-red-800 to-rose-900 border-b border-rose-400/40"
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                activeEmergency.status === "active"
                  ? "bg-amber-400 text-slate-950 animate-bounce shadow-lg"
                  : "bg-white/20 text-white"
              }`}
            >
              <Siren className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-black tracking-wide uppercase flex items-center gap-1.5 flex-wrap">
                <span>
                  {activeEmergency.status === "active"
                    ? t.emergencyAlarmColon
                    : t.emergencyAckColon}
                </span>
                <span className="underline decoration-white/70">
                  {translateLocationLabel(activeEmergency.location_name, uiLang)}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-black/40 text-[10px] font-bold">
                  {translatePresetText(activeEmergency.emergency_type, uiLang)}
                </span>
                {activeEmergency.status === "active" && (
                  <span className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-black tabular-nums">
                    {soundMuted ? t.mutedUpper : t.sirenSoundingUpper} •{" "}
                    {formatAlarmTimer(alarmSecondsLeft)}
                  </span>
                )}
              </p>
              <p className="text-[11px] text-rose-100 truncate">
                {activeEmergency.note ? `${activeEmergency.note} • ` : ""}
                {t.reportedBy} {resolveActorName(activeEmergency.created_by_email, t.safety)} {t.atTime}{" "}
                {new Date(activeEmergency.created_at).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                {activeEmergency.status === "acknowledged"
                  ? ` • ${t.acknowledgedBy} ${resolveActorName(activeEmergency.acknowledged_by_email, t.safety)} ${t.sirenStopped}`
                  : ` • ${t.autoMappedSilenceHint}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleFocusEmergency(activeEmergency)}
              className="px-2.5 py-1.5 rounded-lg bg-white text-rose-700 hover:bg-rose-50 text-xs font-extrabold flex items-center gap-1 shadow cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5" />
              {t.showRoute}
            </button>
            {activeEmergency.status === "active" && (
              <button
                type="button"
                onClick={() => handleAcknowledgeEmergency(activeEmergency.id)}
                className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1 shadow-md cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {t.acknowledgeAndStop}
              </button>
            )}
            <button
              type="button"
              onClick={() => handleResolveEmergency(activeEmergency.id)}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow cursor-pointer"
            >
              {t.resolve}
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          HIGH-PRIORITY ALERT BANNER (ALL ROUTES BLOCKED)
         ===================================================================== */}
      {mode === "medical" &&
        activeTargetLabel &&
        anyPointRoute &&
        !anyPointRoute.found &&
        !hasValidSafetyRoute && (
          <div className="shrink-0 bg-red-800 text-white px-4 py-2 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold shadow-lg z-20">
            <AlertOctagon className="w-5 h-5 shrink-0 animate-pulse" />
            <span>{t.allRoadsBlockedBanner}</span>
          </div>
        )}

      {/* =====================================================================
          MAIN WORKSPACE
         ===================================================================== */}
      <div className="flex-1 flex flex-col-reverse lg:flex-row min-h-0 relative lg:p-3 lg:gap-3">
        {/* Backdrop for slide-over drawer in immersive landscape/fullscreen mode */}
        {isImmersiveMap && mobilePanelOpen && (
          <div
            onClick={() => setMobilePanelOpen(false)}
            className="fixed inset-0 z-30 bg-slate-950/60 backdrop-blur-[2px]"
            aria-hidden="true"
          />
        )}

        {/* LEFT SIDEBAR / MOBILE BOTTOM SHEET / LANDSCAPE SLIDE-OVER DRAWER */}
        <aside
          className={
            isImmersiveMap
              ? mobilePanelOpen
                ? "fixed inset-y-0 left-0 z-40 w-[330px] max-w-[88vw] cmd-panel backdrop-blur-md border-r border-sky-500/30 flex flex-col shadow-2xl"
                : "hidden"
              : `shrink-0 cmd-panel backdrop-blur-md border-t lg:border lg:rounded-3xl w-full lg:w-[355px] flex flex-col transition-all z-20 overflow-hidden ${
                  mobilePanelOpen
                    ? "max-h-[48vh] lg:max-h-none"
                    : "max-h-12 lg:max-h-none"
                }`
          }
        >
          {isImmersiveMap ? (
            <div className="shrink-0 px-3 py-2.5 border-b border-sky-500/25 space-y-2 bg-[#040c1f]/90">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-white truncate">
                  {t.controlsTitle}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleToggleLang}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-bold text-sky-300 cursor-pointer"
                    title={t.switchLangTitle}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>{t.langToggleLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleTheme}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-[11px] font-bold text-slate-200 cursor-pointer"
                    title={uiTheme === "light" ? t.switchToDark : t.switchToLight}
                  >
                    {uiTheme === "light" ? (
                      <Moon className="w-3.5 h-3.5 text-indigo-400" />
                    ) : (
                      <Sun className="w-3.5 h-3.5 text-amber-400" />
                    )}
                    <span>{uiTheme === "light" ? t.darkShort : t.lightShort}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobilePanelOpen(false)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                    aria-label={t.closeMenu}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode("medical");
                    setIsPickingAlternate(false);
                  }}
                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    mode === "medical"
                      ? "cmd-pill-active-blue text-white"
                      : "bg-slate-900 text-slate-300"
                  }`}
                >
                  {t.emergency}
                </button>
                {canUseSafety && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("safety");
                      setIsPickingAnyDestination(false);
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      mode === "safety"
                        ? "cmd-pill-active-amber text-slate-950"
                        : "bg-slate-900 text-slate-300"
                    }`}
                  >
                    {t.safety}
                  </button>
                )}
                {canUseAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode("admin");
                      setIsPickingAlternate(false);
                      setIsPickingAnyDestination(false);
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      mode === "admin"
                        ? "cmd-pill-active-red text-white"
                        : "bg-slate-900 text-slate-300"
                    }`}
                  >
                    {t.admin}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setMobilePanelOpen((v) => !v)}
              className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-sky-500/20 text-xs font-bold text-slate-100 cursor-pointer"
            >
              <span className="truncate">
                {mode === "medical" &&
                  (activeTargetLabel
                    ? `${t.routeTo} ${activeTargetLabel}`
                    : `${t.allNamedPoints} (${allSearchablePoints.length})`)}
                {mode === "safety" &&
                  (isPickingAlternate
                    ? t.markingSafetyAlt
                    : t.safetyControlsSummary)}
                {mode === "admin" && t.adminToolsSummary}
              </span>
              {mobilePanelOpen ? (
                <ChevronDown className="w-4 h-4 text-sky-300" />
              ) : (
                <ChevronUp className="w-4 h-4 text-sky-300" />
              )}
            </button>
          )}

          <div className="p-3.5 sm:p-4 overflow-y-auto flex-1 space-y-4">
            {/* ===============================================================
                MODE 1: EMERGENCY ROUTING VIEW (MEDICAL TEAM)
               =============================================================== */}
            {mode === "medical" && (
              <>
                {/* Origin indicator */}
                <div className="rounded-2xl bg-gradient-to-r from-red-950/75 via-rose-950/50 to-[#081229]/90 border border-red-500/45 shadow-[0_0_18px_rgba(239,68,68,0.18)] p-3 flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-red-500 to-rose-700 flex items-center justify-center shrink-0 shadow-[0_0_14px_rgba(239,68,68,0.5)] border border-red-300/60">
                    <span className="text-white font-black text-lg leading-none">
                      +
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] uppercase tracking-wider font-extrabold text-red-300">
                      {t.fixedOrigin}
                    </p>
                    <p className="text-xs font-bold text-white truncate">
                      {clinicNode
                        ? translateLocationLabel(clinicNode.label, uiLang)
                        : t.defaultClinic}
                    </p>
                  </div>
                </div>

                {/* Instant Pop-Up Autocomplete Search for ALL Site Locations & Points */}
                <div className="space-y-2 relative">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      {t.allSiteLocations} ({zoneNodes.length} {t.areas} •{" "}
                      {allSearchablePoints.length} {t.totalPoints})
                    </p>
                    <button
                      type="button"
                      onClick={handleTogglePickAnyDestination}
                      className={`text-[11px] font-bold px-2 py-1 rounded-lg border transition cursor-pointer ${
                        isPickingAnyDestination
                          ? "bg-sky-600 border-sky-400 text-white"
                          : "bg-sky-500/15 border-sky-500/40 text-sky-300 hover:bg-sky-500/25"
                      }`}
                    >
                      {isPickingAnyDestination ? t.tapMapDots : t.tapAnySpot}
                    </button>
                  </div>

                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={zoneSearch}
                      onFocus={() => setSearchFocused(true)}
                      onBlur={() =>
                        setTimeout(() => setSearchFocused(false), 180)
                      }
                      onChange={(e) => {
                        setZoneSearch(e.target.value);
                        setSearchFocused(true);
                      }}
                      onKeyDown={(e) => {
                        if (
                          e.key === "Enter" &&
                          searchPopupMatches.length > 0
                        ) {
                          e.preventDefault();
                          handleSelectAnyPoint(searchPopupMatches[0]);
                        }
                      }}
                      placeholder={t.searchPlaceholder}
                      className="w-full rounded-xl bg-[#040c1f]/90 border border-sky-500/30 pl-9 pr-8 py-2.5 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-400/35 shadow-inner"
                    />
                    {zoneSearch && (
                      <button
                        type="button"
                        onClick={() => setZoneSearch("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {/* INSTANT POP-UP AUTOCOMPLETE DROPDOWN */}
                    {searchFocused && zoneSearch.trim().length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl bg-slate-900 border border-sky-500/60 shadow-2xl max-h-64 overflow-y-auto divide-y divide-slate-800/80">
                        {searchPopupMatches.length === 0 ? (
                          <div className="p-3 text-xs text-slate-400 text-center">
                            {t.noMatchingPrefix} &ldquo;{zoneSearch}&rdquo;.{" "}
                            <span className="text-sky-300 font-semibold">
                              {t.goAnywhere}
                            </span>{" "}
                            {t.useGoAnywhereHint}
                          </div>
                        ) : (
                          searchPopupMatches.slice(0, 25).map((pt) => (
                            <button
                              key={`pop-${pt.id}`}
                              type="button"
                              onMouseDown={(e) => {
                                e.preventDefault();
                                handleSelectAnyPoint(pt);
                              }}
                              className="w-full text-left px-3 py-2.5 hover:bg-sky-600/25 transition flex items-center justify-between gap-2 cursor-pointer"
                            >
                              <div className="flex items-start gap-2 min-w-0">
                                <MapPin
                                  className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                    pt.node_type === "clinic"
                                      ? "text-red-400"
                                      : pt.node_type === "zone"
                                      ? "text-sky-400"
                                      : "text-amber-400"
                                  }`}
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-white truncate">
                                    {translateLocationLabel(pt.label, uiLang)}
                                  </p>
                                  {getFullLocationName(pt.label, pt.full_name, uiLang) !==
                                    translateLocationLabel(pt.label, uiLang) && (
                                    <p className="text-[10px] text-slate-400 truncate">
                                      {getFullLocationName(
                                        pt.label,
                                        pt.full_name,
                                        uiLang
                                      )}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <span
                                className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                                  pt.node_type === "clinic"
                                    ? "bg-red-500/20 text-red-300"
                                    : pt.node_type === "zone"
                                    ? "bg-sky-500/20 text-sky-300"
                                    : "bg-amber-500/20 text-amber-300"
                                }`}
                              >
                                {pt.node_type === "zone"
                                  ? t.areaBadge
                                  : pt.node_type === "clinic"
                                  ? t.clinicBadge
                                  : t.roadPtBadge}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    )}
                  </div>

                  {/* Scrollable Full-Name Site Areas List */}
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {filteredZones.map((zone) => {
                      const active =
                        !activeEmergencyId &&
                        !customTargetPoint &&
                        zone.id === selectedZoneId;
                      return (
                        <button
                          key={zone.id}
                          type="button"
                          onClick={() => handleSelectAnyPoint(zone)}
                          className={`w-full text-left px-3 py-2 rounded-xl border text-[11px] font-semibold transition flex items-center justify-between gap-2 cursor-pointer ${
                            active
                              ? "cmd-location-active text-white"
                              : "bg-[#061128]/75 border-sky-500/15 text-slate-200 hover:border-sky-400/50 hover:bg-[#0b1d42]/80"
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <MapPin
                              className={`w-3.5 h-3.5 shrink-0 ${
                                active ? "text-sky-200" : "text-sky-400/70"
                              }`}
                            />
                            <span className="leading-snug truncate">
                              {translateLocationLabel(zone.label, uiLang)}
                            </span>
                          </span>
                          <span
                            className={`text-xs font-bold shrink-0 ${
                              active ? "text-white" : "text-slate-500"
                            }`}
                          >
                            ›
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Active Route Summary, Nearest-Road Drop-Off & Dual Toggle */}
                {activeTargetLabel && (
                  <div
                    className={`rounded-2xl p-3.5 space-y-3 ${
                      activeEmergencyId
                        ? "bg-gradient-to-b from-rose-950/70 to-[#081229]/95 border border-rose-500/60 shadow-[0_0_22px_rgba(244,63,94,0.25)]"
                        : "cmd-card"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex items-start gap-2">
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            activeEmergencyId ? "text-rose-400" : "text-emerald-400"
                          }`}
                        />
                        <div className="min-w-0">
                          <p
                            className={`text-[10px] uppercase tracking-wider font-extrabold ${
                              activeEmergencyId
                                ? "text-rose-300"
                                : "text-sky-300/90"
                            }`}
                          >
                            {activeEmergencyId
                              ? t.autoMappedEmergency
                              : t.activeEmergencyRoute}
                          </p>
                          <p className="text-sm font-extrabold text-white leading-snug">
                            {activeTargetLabel}
                          </p>
                        </div>
                      </div>
                      {activeMetrics && (
                        <div className="text-right shrink-0">
                          <p className="text-sm font-black text-emerald-400 drop-shadow-[0_0_8px_rgba(52,211,153,0.45)]">
                            {translateEtaLabel(activeMetrics.etaLabel, uiLang)}
                          </p>
                          <p className="text-[11px] text-sky-200/75">
                            ~{activeMetrics.meters} {t.mDrive}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Nearest Open Road Drop-Off Banner */}
                    {offRoadMeters > 0 && anyPointRoute && (
                      <div className="rounded-xl bg-amber-500/15 border border-amber-400/45 p-2.5 flex items-start gap-2">
                        <Footprints className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                        <div className="text-xs space-y-0.5">
                          <p className="font-bold text-amber-200">
                            {t.nearestDropOff}
                          </p>
                          <p className="text-amber-100/90 leading-snug">
                            {t.roadStopsAt}{" "}
                            <span className="font-semibold text-white">
                              {translateRoadName(
                                anyPointRoute.dropOffRoadName.replace(
                                  /\s*\(Sec\s+\d+\/\d+\)$/i,
                                  ""
                                ),
                                uiLang
                              )}
                            </span>{" "}
                            {t.finalApproachIs}{" "}
                            <span className="font-bold text-amber-300">
                              ~{offRoadMeters} {t.offRoadSuffix}
                            </span>
                          </p>
                        </div>
                      </div>
                    )}

                    {/* 1-Click Toggle when both Safety & Auto routes exist and differ */}
                    {bothRoutesExistAndDiffer && (
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800">
                        <button
                          type="button"
                          onClick={() => setActiveRouteDisplay("safety")}
                          className={`py-2 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            activeRouteDisplay === "safety"
                              ? "bg-emerald-600 text-white"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          {t.alternativeRoute}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveRouteDisplay("auto")}
                          className={`py-2 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                            activeRouteDisplay === "auto"
                              ? "bg-sky-600 text-white"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          {t.shortestOpenRoute}
                        </button>
                      </div>
                    )}

                    {/* Safety / Custom Alternative Route Badge */}
                    {!activeEmergencyId &&
                      !customTargetPoint &&
                      hasValidSafetyRoute &&
                      safetyRoute && (
                        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 p-2.5 space-y-1">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                            <ShieldCheck className="w-4 h-4 shrink-0" />
                            <span className="truncate">
                              {safetyRoute.route.title ||
                                t.recommendedAltFallback}{" "}
                              ({resolveActorName(safetyRoute.route.created_by_email, t.safety)})
                            </span>
                          </div>
                          {safetyRoute.route.note && (
                            <p className="text-xs text-emerald-100/90 leading-snug">
                              {safetyRoute.route.note}
                            </p>
                          )}
                        </div>
                      )}

                    {/* Turn-by-turn road segments */}
                    {(!activeEmergencyId &&
                    !customTargetPoint &&
                    activeRouteDisplay === "safety" &&
                    hasValidSafetyRoute &&
                    safetyRoute
                      ? safetyRoute.roadNames
                      : anyPointRoute?.found
                      ? anyPointRoute.roadNames
                      : []
                    ).length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                          <Navigation className="w-3.5 h-3.5 text-emerald-400" />
                          {t.turnByTurnCorridor}
                        </p>
                        <ol className="space-y-1 text-xs text-slate-100">
                          {(!activeEmergencyId &&
                          !customTargetPoint &&
                          activeRouteDisplay === "safety" &&
                          hasValidSafetyRoute &&
                          safetyRoute
                            ? safetyRoute.roadNames
                            : anyPointRoute?.roadNames ?? []
                          )
                            .map((rd) =>
                              rd.replace(/\s*\(Sec\s+\d+\/\d+\)$/i, "")
                            )
                            .filter((rd, i, arr) => i === 0 || rd !== arr[i - 1])
                            .map((rd, idx) => (
                              <li
                                key={`${rd}-${idx}`}
                                className="flex items-center gap-2.5 bg-[#06132b]/85 px-2.5 py-1.5 rounded-xl border border-sky-500/15"
                              >
                                <span className="w-5 h-5 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-[10px] font-black flex items-center justify-center text-slate-950 shadow-[0_0_8px_rgba(52,211,153,0.45)] shrink-0">
                                  {idx + 1}
                                </span>
                                <span className="truncate font-medium">
                                  {translateRoadName(rd, uiLang)}
                                </span>
                              </li>
                            ))}
                        </ol>
                      </div>
                    )}
                  </div>
                )}

                {/* Active Dropped Roadblock Points */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wider text-red-400 flex items-center gap-1.5">
                      <Ban className="w-3.5 h-3.5" />
                      {t.activeRoadblockPoints} ({blockPins.length})
                    </p>
                    <button
                      type="button"
                      onClick={handleToggleDropBlockPin}
                      className="text-[11px] font-bold text-red-300 hover:text-white cursor-pointer"
                    >
                      {t.dropPin}
                    </button>
                  </div>
                  {blockPins.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      {t.noCustomPins}
                    </p>
                  ) : (
                    blockPins.map((pin) => (
                      <div
                        key={pin.id}
                        className="rounded-xl bg-red-950/40 border border-red-500/40 p-2.5 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <p className="text-xs font-bold text-red-200 truncate">
                            {translateRoadName(pin.road_name, uiLang)}
                          </p>
                          <p className="text-[11px] text-slate-200">
                            {translatePresetText(pin.reason, uiLang)}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {pin.severity === "closed"
                              ? t.fullBlock
                              : t.cautionUpper}{" "}
                            • {t.byLabel} {resolveActorName(pin.created_by_email, t.safety)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteBlockPin(pin.id)}
                          className="px-2 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-[10px] font-bold text-emerald-200 hover:text-white shrink-0 cursor-pointer"
                        >
                          {t.clear}
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {/* Active Alternative Routes */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                      <Route className="w-3.5 h-3.5" />
                      {t.alternativeRoutes} ({recommendedRoutes.length})
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleToggleAddJunction}
                        className="text-[11px] font-bold text-purple-400 hover:text-purple-200 cursor-pointer"
                      >
                        + {t.addJunction}
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleDrawAltRoute}
                        className="text-[11px] font-bold text-emerald-300 hover:text-white cursor-pointer"
                      >
                        {t.drawRoute}
                      </button>
                    </div>
                  </div>
                  {recommendedRoutes.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      {t.noAltRoutes}
                    </p>
                  ) : (
                    recommendedRoutes.map((rec) => {
                      const tz = zoneNodes.find(
                        (z) => z.id === rec.target_zone_node_id
                      );
                      const isDrawn =
                        Array.isArray(rec.waypoints) &&
                        rec.waypoints.length >= 2;
                      return (
                        <div
                          key={rec.id}
                          className="rounded-xl bg-emerald-950/30 border border-emerald-500/35 p-2.5 flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="text-xs font-bold text-emerald-200 truncate">
                              {rec.title ||
                                (tz
                                  ? `${t.toPrefix} ${translateLocationLabel(tz.label, uiLang)}`
                                  : t.siteAltRoute)}
                            </p>
                            {rec.note && (
                              <p className="text-[11px] text-slate-300">
                                {rec.note}
                              </p>
                            )}
                            <p className="text-[10px] text-slate-400">
                              {isDrawn
                                ? `${rec.waypoints?.length ?? 0} ${t.waypointsLabel}`
                                : `${rec.edge_ids.length} ${t.roadSectionsLabel}`}{" "}
                              • {t.byLabel} {resolveActorName(rec.created_by_email, t.safety)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteRecommendedRoute(rec.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Active Closed Road Segments Feed */}
                <div className="space-y-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {t.closedRoadSections} ({closedEdges.length})
                  </p>
                  {closedEdges.length === 0 ? (
                    <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 text-xs text-emerald-200 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      {t.allMainRoadsOpen}
                    </div>
                  ) : (
                    closedEdges.map((edge) => (
                      <div
                        key={edge.id}
                        className="rounded-xl bg-red-950/35 border border-red-500/35 p-3 space-y-1"
                      >
                        <p className="text-xs font-bold text-red-200">
                          {translateRoadName(edge.road_name, uiLang)}
                        </p>
                        <p className="text-xs text-slate-300">
                          {edge.reason
                            ? translatePresetText(edge.reason, uiLang)
                            : t.blockedBySafety}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {t.closedBy}{" "}
                          <span className="font-semibold text-slate-200">
                            {resolveActorName(edge.updated_by_email, t.safety)}
                          </span>{" "}
                          •{" "}
                          {new Date(edge.updated_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                {/* Recently Reopened Road Segments */}
                {recentlyReopenedEdges.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t.recentlyReopenedRoads} ({recentlyReopenedEdges.length})
                    </p>
                    {recentlyReopenedEdges.map((edge) => (
                      <div
                        key={edge.id}
                        className="rounded-xl bg-emerald-950/30 border border-emerald-500/30 p-2.5 space-y-0.5"
                      >
                        <p className="text-xs font-bold text-emerald-200 truncate">
                          {translateRoadName(edge.road_name, uiLang)}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {t.reopenedBy}{" "}
                          <span className="font-semibold text-emerald-100">
                            {resolveActorName(edge.updated_by_email, t.safety)}
                          </span>{" "}
                          •{" "}
                          {new Date(edge.updated_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* ===============================================================
                MODE 2: SITE SAFETY VIEW (FIELD OFFICER MODE)
               =============================================================== */}
            {mode === "safety" && (
              <>
                {/* Prominent Emergency Alarm Trigger Button */}
                <button
                  type="button"
                  onClick={handleToggleTriggerEmergency}
                  className={`w-full flex items-center justify-between gap-2 py-3.5 px-4 rounded-2xl border text-xs font-extrabold transition cursor-pointer ${
                    isTriggeringEmergency
                      ? "bg-gradient-to-r from-[#ff2a44] to-[#dc143c] border-white !text-white shadow-[0_8px_24px_rgba(244,63,94,0.5)] animate-pulse"
                      : "bg-gradient-to-r from-[#ff2a44] via-[#f4243e] to-[#dc143c] hover:from-[#ff3b53] hover:to-[#e11d48] border-rose-300/60 !text-white shadow-[0_8px_22px_rgba(225,29,72,0.38)]"
                  }`}
                >
                  <span className="flex items-center gap-2.5 text-left">
                    <span className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                      <Siren className="w-4 h-4 text-white" />
                    </span>
                    <span className="leading-snug">
                      {isTriggeringEmergency
                        ? t.tapEmergencyOnMap
                        : t.triggerEmergencyBtn}
                    </span>
                  </span>
                  <span className="text-base font-black text-white/80">›</span>
                </button>

                {isPickingAlternate ? (
                  <div className="rounded-2xl bg-emerald-950/40 border border-emerald-500/50 p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                        <Route className="w-4 h-4" />
                        {t.markAltOnMap}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPickingAlternate(false);
                          setDraftAltEdgeIds([]);
                        }}
                        className="text-xs text-slate-400 hover:text-white cursor-pointer"
                      >
                        {t.cancel}
                      </button>
                    </div>
                    <p className="text-xs text-emerald-100/90">
                      {t.tapOpenRoadSections}{" "}
                      <strong className="text-white">
                        {draftAltEdgeIds.length} {t.sections}
                      </strong>
                    </p>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-semibold text-slate-300">
                        {t.targetAreaOptional}
                      </label>
                      <select
                        value={draftAltZoneId}
                        onChange={(e) => setDraftAltZoneId(e.target.value)}
                        className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                      >
                        <option value="">{t.allAreasBypass}</option>
                        {zoneNodes.map((z) => (
                          <option key={z.id} value={z.id}>
                            {translateLocationLabel(z.label, uiLang)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-semibold text-slate-300">
                        {t.safetyNoteLabel}
                      </label>
                      <input
                        type="text"
                        value={draftAltNote}
                        onChange={(e) => setDraftAltNote(e.target.value)}
                        placeholder={t.safetyNotePlaceholder}
                        className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={draftAltEdgeIds.length === 0}
                      onClick={handleSaveRecommendedAlternate}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold transition cursor-pointer"
                    >
                      {t.saveRecommendedAlt} ({draftAltEdgeIds.length})
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={handleToggleDropBlockPin}
                        className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-gradient-to-r from-[#1e1b4b] to-[#312e81] hover:from-[#312e81] hover:to-[#3730a3] border border-indigo-400/40 !text-white text-xs font-extrabold shadow-[0_6px_16px_rgba(30,27,75,0.28)] transition cursor-pointer"
                      >
                        <Ban className="w-4 h-4 text-rose-400" />
                        {t.dropRoadblock}
                      </button>
                      <button
                        type="button"
                        onClick={handleToggleDrawAltRoute}
                        className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-gradient-to-r from-[#059669] to-[#10b981] hover:from-[#047857] hover:to-[#059669] border border-emerald-300/50 !text-white text-xs font-extrabold shadow-[0_6px_16px_rgba(5,150,105,0.32)] transition cursor-pointer"
                      >
                        <Route className="w-4 h-4 text-white" />
                        {t.drawAltRoute}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleAddJunction}
                      className={`w-full flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl border !text-white text-xs font-extrabold transition cursor-pointer ${
                        isAddingJunction
                          ? "bg-purple-600 border-white ring-2 ring-purple-300 animate-pulse shadow-[0_6px_18px_rgba(147,51,234,0.45)]"
                          : "bg-gradient-to-r from-[#6d28d9] to-[#7c3aed] hover:from-[#7c3aed] hover:to-[#8b5cf6] border-purple-300/50 shadow-[0_6px_16px_rgba(109,40,217,0.3)]"
                      }`}
                    >
                      <PlusCircle className="w-4 h-4 text-purple-100" />
                      {isAddingJunction ? t.cancelJunction : t.addJunction}
                    </button>
                  </div>
                )}

                {/* Active Emergency Alarms List (Safety View) */}
                {emergencyAlerts.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold uppercase tracking-wider text-rose-400 flex items-center gap-1.5">
                      <Siren className="w-3.5 h-3.5 animate-pulse" />
                      {t.activeEmergencyAlarms} ({emergencyAlerts.length})
                    </p>
                    {emergencyAlerts.map((alert) => (
                      <div
                        key={alert.id}
                        className={`rounded-xl border p-2.5 space-y-1.5 ${
                          alert.status === "active"
                            ? "bg-red-950/75 border-red-400/80 shadow-md shadow-red-950/60"
                            : "bg-rose-950/50 border-rose-500/50"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white leading-snug flex items-center gap-1.5 flex-wrap">
                              <span>
                                {translateLocationLabel(alert.location_name, uiLang)}
                              </span>
                              <span
                                className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                                  alert.status === "active"
                                    ? "bg-amber-400 text-slate-950 animate-pulse"
                                    : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                                }`}
                              >
                                {alert.status === "active"
                                  ? t.sounding
                                  : t.acknowledged}
                              </span>
                            </p>
                            <p className="text-[11px] text-rose-200">
                              {translatePresetText(alert.emergency_type, uiLang)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {alert.status === "active" && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleAcknowledgeEmergency(alert.id)
                                }
                                className="px-2 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-[10px] font-extrabold text-slate-950 flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                {t.acknowledge}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleResolveEmergency(alert.id)}
                              className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[10px] font-bold text-white cursor-pointer"
                            >
                              {t.resolve}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {selectedEdge && !isPickingAlternate && (
                  <div className="rounded-2xl bg-slate-950 border border-slate-700 p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-bold text-white truncate">
                        {translateRoadName(selectedEdge.road_name, uiLang)}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSelectedEdgeId(null)}
                        className="p-1 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {selectedEdge.updated_by_email &&
                      !(selectedEdge.status === "open" && bulkSeededTimestamps.has((selectedEdge.updated_at || "").slice(0, 19))) && (
                        <p className="text-[11px] text-slate-400 -mt-1.5">
                          {selectedEdge.status === "closed"
                            ? t.closedBy
                            : selectedEdge.status === "caution"
                            ? t.cautionBy
                            : t.reopenedBy}{" "}
                          <span className="font-semibold text-slate-200">
                            {resolveActorName(selectedEdge.updated_by_email, t.safety)}
                          </span>{" "}
                          •{" "}
                          {new Date(selectedEdge.updated_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      )}

                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: "open", label: t.open, color: "bg-emerald-600" },
                          {
                            id: "closed",
                            label: t.closed,
                            color: "bg-red-600",
                          },
                          {
                            id: "caution",
                            label: t.caution,
                            color: "bg-amber-500 text-slate-950",
                          },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setEdgeStatusDraft(opt.id)}
                          className={`py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                            edgeStatusDraft === opt.id
                              ? `${opt.color} text-white shadow`
                              : "bg-slate-900 border border-slate-800 text-slate-400 hover:text-white"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {edgeStatusDraft !== "open" && (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={edgeReasonDraft}
                          onChange={(e) => setEdgeReasonDraft(e.target.value)}
                          placeholder={t.shortReasonPlaceholder}
                          className="w-full rounded-xl bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                        />
                        <div className="flex flex-wrap gap-1">
                          {CLOSURE_REASON_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => setEdgeReasonDraft(preset)}
                              className="px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[10px] text-slate-300 cursor-pointer"
                            >
                              {translatePresetText(preset, uiLang)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleSaveEdgeStatus}
                      className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold transition cursor-pointer"
                    >
                      {t.saveLiveRoadUpdate}
                    </button>

                    {justClosedEdgeId === selectedEdge.id && (
                      <button
                        type="button"
                        onClick={() => startPickingAlternate(selectedEdge.id)}
                        className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Route className="w-4 h-4" />
                        {t.markAltOnMap}
                      </button>
                    )}
                  </div>
                )}

                {/* Quick Road Section List */}
                <div className="space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    {t.tapRoadSectionOnMap} ({edges.length})
                  </p>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                    {edges.map((edge) => (
                      <button
                        key={edge.id}
                        type="button"
                        onClick={() => handleSelectEdgeForSafety(edge)}
                        className={`w-full text-left px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                          selectedEdgeId === edge.id
                            ? "bg-slate-800 border-sky-400 text-white"
                            : "bg-slate-950/60 border-slate-800 text-slate-200 hover:border-slate-600"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">
                            {translateRoadName(edge.road_name, uiLang)}
                          </p>
                          {edge.updated_by_email &&
                            !(edge.status === "open" && bulkSeededTimestamps.has((edge.updated_at || "").slice(0, 19))) && (
                              <p className="text-[10px] text-slate-400 truncate">
                                {edge.status === "closed"
                                  ? t.closedBy
                                  : edge.status === "caution"
                                  ? t.cautionBy
                                  : t.reopenedBy}{" "}
                                {resolveActorName(edge.updated_by_email, t.safety)}
                              </p>
                            )}
                        </div>
                        <span
                          className={`text-[10px] font-extrabold uppercase px-2.5 py-0.5 rounded-full shrink-0 ${
                            edge.status === "closed"
                              ? "bg-rose-600 !text-white shadow-sm"
                              : edge.status === "caution"
                              ? "bg-amber-500 !text-white shadow-sm"
                              : "bg-emerald-500 !text-white shadow-sm"
                          }`}
                        >
                          {edge.status === "closed"
                            ? t.closed
                            : edge.status === "caution"
                            ? t.caution
                            : t.open}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Active Dropped Roadblocks */}
                {blockPins.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-rose-600 flex items-center gap-1.5">
                      <Ban className="w-3.5 h-3.5 text-rose-500" />
                      {t.droppedRoadblockPoints} ({blockPins.length})
                    </p>
                    {blockPins.map((pin) => (
                      <div
                        key={pin.id}
                        className={`rounded-2xl border p-3 flex items-start justify-between gap-2 ${
                          uiTheme === "light"
                            ? "bg-rose-50 border-rose-200 shadow-sm"
                            : "bg-red-950/35 border-red-500/35"
                        }`}
                      >
                        <div className="min-w-0">
                          <p
                            className={`text-xs font-extrabold truncate ${
                              uiTheme === "light" ? "text-slate-900" : "text-red-200"
                            }`}
                          >
                            {translateRoadName(pin.road_name, uiLang)}
                          </p>
                          <p
                            className={`text-[11px] ${
                              uiTheme === "light" ? "text-slate-600" : "text-slate-300"
                            }`}
                          >
                            {translatePresetText(pin.reason, uiLang)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteBlockPin(pin.id)}
                          className={`p-1.5 rounded-lg cursor-pointer shrink-0 transition ${
                            uiTheme === "light"
                              ? "text-rose-600 hover:bg-rose-100"
                              : "text-emerald-300 hover:bg-emerald-600/20"
                          }`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* ===============================================================
                MODE 3: ADMIN / MAP EDITOR (PROJECT DOCTOR)
               =============================================================== */}
            {mode === "admin" && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowLayoutsModal(true)}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/40 text-sky-200 text-xs font-bold cursor-pointer"
                  >
                    <Layers className="w-4 h-4" />
                    {t.layoutsBtn} ({layouts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowUsersModal(true)}
                    className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-200 text-xs font-bold cursor-pointer"
                  >
                    <Users className="w-4 h-4" />
                    <span>{t.usersBtn} ({profiles.length})</span>
                    {pendingProfilesCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black">
                        {pendingProfilesCount}
                      </span>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  disabled={isRestoringRoads}
                  onClick={handleRestoreOriginalRoadNetwork}
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-50 border border-amber-400/45 text-amber-200 text-xs font-bold transition cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isRestoringRoads ? "animate-spin" : ""}`}
                  />
                  <span>
                    {isRestoringRoads
                      ? t.restoringRoads
                      : t.restoreOriginalRoadsBtn}
                  </span>
                </button>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      {t.visualGraphBuilder}
                    </p>
                    <button
                      type="button"
                      disabled={undoStack.length === 0}
                      onClick={handleUndo}
                      className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white disabled:opacity-35 cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      {t.undo}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        {
                          id: "select",
                          label: t.toolEditDrag,
                          icon: <MousePointer2 className="w-3.5 h-3.5" />,
                        },
                        {
                          id: "connect_road",
                          label: t.toolConnectRoad,
                          icon: <GitBranch className="w-3.5 h-3.5" />,
                        },
                        {
                          id: "add_zone",
                          label: t.toolAddArea,
                          icon: <MapPin className="w-3.5 h-3.5" />,
                        },
                        {
                          id: "add_intersection",
                          label: t.toolIntersection,
                          icon: <PlusCircle className="w-3.5 h-3.5" />,
                        },
                        {
                          id: "add_clinic",
                          label: t.toolSetClinic,
                          icon: <Activity className="w-3.5 h-3.5" />,
                        },
                        {
                          id: "split_road",
                          label: t.toolSplitRoad,
                          icon: <Scissors className="w-3.5 h-3.5" />,
                        },
                        {
                          id: "delete",
                          label: t.toolDeleteItem,
                          icon: <Trash2 className="w-3.5 h-3.5" />,
                        },
                      ] as Array<{
                        id: EditorTool;
                        label: string;
                        icon: React.ReactNode;
                      }>
                    ).map((tool) => (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => {
                          setEditorTool(tool.id);
                          setConnectFromNodeId(null);
                        }}
                        className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                          editorTool === tool.id
                            ? tool.id === "delete"
                              ? "bg-red-600 border-red-400 !text-white"
                              : tool.id === "split_road"
                              ? "bg-amber-500 border-amber-300 text-slate-950 font-bold"
                              : tool.id === "add_intersection"
                              ? "bg-purple-600 border-purple-400 !text-white font-bold"
                              : "bg-sky-600 border-sky-400 !text-white"
                            : "bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600"
                        }`}
                      >
                        {tool.icon}
                        <span>{tool.label}</span>
                      </button>
                    ))}
                  </div>

                  {editorTool === "split_road" && (
                    <div className="rounded-xl bg-amber-500/10 border border-amber-400/40 p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-amber-200">
                          {t.splitPartsLabel}
                        </span>
                        <div className="flex items-center gap-1">
                          {([2, 3, 4] as const).map((cnt) => (
                            <button
                              key={cnt}
                              type="button"
                              onClick={() => setSplitPartsCount(cnt)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                                splitPartsCount === cnt
                                  ? "bg-amber-400 text-slate-950 shadow"
                                  : "bg-slate-900 text-slate-300 border border-slate-700 hover:border-amber-400/60"
                              }`}
                            >
                              {cnt} {t.partsUnit}
                            </button>
                          ))}
                        </div>
                      </div>
                      <p className="text-[11px] text-amber-100/85 leading-snug">
                        {t.splitRoadHint}
                      </p>
                    </div>
                  )}
                </div>

                {/* Editable Area / Location Names for Admin */}
                <div className="space-y-2 rounded-xl bg-slate-950/80 border border-slate-800 p-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
                    {t.editAreaNamesTitle}
                  </p>
                  {editingNodeId ? (
                    <div className="space-y-2">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase text-slate-400">
                          {t.shortMapNameLabel}
                        </label>
                        <input
                          type="text"
                          value={editNodeShortName}
                          onChange={(e) => setEditNodeShortName(e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-sky-500/60 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-400"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase text-slate-400">
                          {t.fullHoverNameLabel}
                        </label>
                        <input
                          type="text"
                          value={editNodeFullName}
                          onChange={(e) => setEditNodeFullName(e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-400"
                        />
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={handleSaveNodeName}
                          className="flex-1 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                        >
                          {t.saveName}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingNodeId(null)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                        >
                          {t.cancel}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-[11px] text-slate-400">
                        {t.tapAreaToRename}
                      </p>
                      <input
                        type="text"
                        value={adminAreaFilter}
                        onChange={(e) => setAdminAreaFilter(e.target.value)}
                        placeholder={t.filterAreasPlaceholder}
                        className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                      />
                      <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                        {allSearchablePoints
                          .filter((pt) =>
                            !adminAreaFilter.trim()
                              ? true
                              : getSearchableLocationText(
                                  pt.label,
                                  pt.full_name
                                ).includes(adminAreaFilter.trim().toLowerCase())
                          )
                          .slice(0, 40)
                          .map((pt) => (
                            <button
                              key={`edit-${pt.id}`}
                              type="button"
                              onClick={() => handleStartEditNode(pt)}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-sky-600/20 border border-slate-800 hover:border-sky-500/40 text-xs text-slate-200 flex items-center justify-between gap-2 transition cursor-pointer"
                            >
                              <span className="truncate font-medium">
                                {translateLocationLabel(pt.label, uiLang)}
                              </span>
                              <span className="text-[10px] text-sky-300 font-semibold shrink-0">
                                {t.edit}
                              </span>
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 text-xs text-slate-400 space-y-1">
                  <p className="font-semibold text-slate-200">
                    {t.currentLayoutStats}
                  </p>
                  <p>
                    • {t.clinicOriginStat}{" "}
                    <span className="text-white">
                      {clinicNode
                        ? translateLocationLabel(clinicNode.label, uiLang)
                        : t.notPlaced}
                    </span>
                  </p>
                  <p>
                    • {t.namedAreasStat}{" "}
                    <span className="text-white">{zoneNodes.length}</span> |{" "}
                    {t.roadPointsStat}{" "}
                    <span className="text-white">
                      {
                        nodes.filter((n) => n.node_type === "intersection")
                          .length
                      }
                    </span>
                  </p>
                  <p>
                    • {t.roadSectionsStat}{" "}
                    <span className="text-white">{edges.length}</span> |{" "}
                    {t.roadblockPinsStat}{" "}
                    <span className="text-white">{blockPins.length}</span>
                  </p>
                </div>
              </>
            )}
          </div>
        </aside>

        {/* INTERACTIVE ZOOM/PAN SITE MAP */}
        <main className={`flex-1 min-h-0 relative ${isImmersiveMap ? "p-0" : "p-1 sm:p-2 lg:p-0"}`}>
          <div className={`w-full h-full overflow-hidden cmd-map-frame relative ${isImmersiveMap ? "rounded-none border-0" : "rounded-2xl lg:rounded-3xl"}`}>
          {activeLayout ? (
            <SiteMap
              layout={activeLayout}
              nodes={nodes}
              edges={edges}
              blockPins={blockPins}
              customAltRoutes={customAltRoutes}
              emergencyAlerts={emergencyAlerts}
              activeEmergencyId={activeEmergencyId}
              canTriggerEmergency={canUseSafety}
              mode={mode}
              selectedZoneId={selectedZoneId}
              customTargetPoint={customTargetPoint}
              anyPointRoute={anyPointRoute}
              safetyRoute={safetyRoute}
              activeRouteDisplay={activeRouteDisplay}
              selectedEdgeId={selectedEdgeId}
              isPickingAlternate={isPickingAlternate}
              draftAlternateEdgeIds={draftAltEdgeIds}
              isPickingAnyDestination={isPickingAnyDestination}
              isTriggeringEmergency={isTriggeringEmergency}
              pendingEmergencyPoint={
                pendingEmergencyDraft
                  ? {
                      x: pendingEmergencyDraft.x,
                      y: pendingEmergencyDraft.y,
                      locationName: pendingEmergencyDraft.locationName,
                    }
                  : null
              }
              isDroppingBlockPin={isDroppingBlockPin}
              pendingBlockPoint={
                pendingBlockDraft
                  ? {
                      x: pendingBlockDraft.x,
                      y: pendingBlockDraft.y,
                      roadName: pendingBlockDraft.roadName,
                      snapped: pendingBlockDraft.snapped,
                    }
                  : null
              }
              isDrawingAltRoute={isDrawingAltRoute}
              draftAltWaypoints={draftAltWaypoints}
              editorTool={editorTool}
              connectFromNodeId={connectFromNodeId}
              onSelectZone={(id) => {
                setActiveEmergencyId(null);
                setCustomTargetPoint(null);
                setSelectedZoneId(id);
                setIsPickingAnyDestination(false);
                setMobilePanelOpen(true);
              }}
              onSelectEdge={handleSelectEdgeForSafety}
              onToggleDraftAlternateEdge={handleToggleDraftAlternateEdge}
              onTogglePickAnyDestination={handleTogglePickAnyDestination}
              onMapPickDestination={handleMapPickDestination}
              onToggleTriggerEmergency={handleToggleTriggerEmergency}
              onMapTriggerEmergency={handleMapTriggerEmergency}
              onFocusEmergency={handleFocusEmergency}
              onAcknowledgeEmergency={handleAcknowledgeEmergency}
              onResolveEmergency={handleResolveEmergency}
              onToggleDropBlockPin={handleToggleDropBlockPin}
              onMapDropBlockPin={handleMapDropBlockPin}
              onDeleteBlockPin={handleDeleteBlockPin}
              onToggleDrawAltRoute={handleToggleDrawAltRoute}
              onMapAddAltWaypoint={handleMapAddAltWaypoint}
              onDeleteAltRoute={handleDeleteRecommendedRoute}
              isAddingJunction={isAddingJunction}
              onToggleAddJunction={handleToggleAddJunction}
              onMapAddJunction={async (xPercent, yPercent) => {
                setIsAddingJunction(false);
                await handleMapAddNode(xPercent, yPercent, "intersection");
              }}
              onSetJunctionStatus={handleSetJunctionStatus}
              onMapAddNode={handleMapAddNode}
              onNodeClickAdmin={handleNodeClickAdmin}
              onEdgeClickAdmin={handleEdgeClickAdmin}
              onMoveNode={handleMoveNode}
              isImmersiveMap={isImmersiveMap}
              isMapFullscreen={isMapFullscreen}
              onToggleFullscreen={handleToggleFullscreen}
              onOpenMobileMenu={() => setMobilePanelOpen(true)}
              uiLang={uiLang}
              uiTheme={uiTheme}
              resolveActorName={resolveActorName}
            />
          ) : (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-3">
              <p className="text-slate-300 font-semibold">
                {isSeedingDefaultMap
                  ? t.loadingMasterLayout
                  : t.noActiveLayout}
              </p>
              {canUseAdmin && !isSeedingDefaultMap && (
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      seedDefaultLayoutToSupabase(currentUser.email)
                    }
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer shadow-lg shadow-emerald-600/25"
                  >
                    {t.loadMasterMap}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLayoutsModal(true)}
                    className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                  >
                    {t.uploadCustomLayout}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* FLOATING CARD 0: CONFIRM TRIGGER EMERGENCY ALARM */}
          {pendingEmergencyDraft && (
            <div className="absolute bottom-2 right-2 left-2 sm:bottom-4 sm:right-4 sm:left-auto sm:w-[360px] max-h-[calc(100dvh-16px)] overflow-y-auto z-40 rounded-2xl bg-rose-950/95 border-2 border-rose-400 p-3 sm:p-4 shadow-2xl backdrop-blur space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Siren className="w-5 h-5 text-rose-300 animate-pulse" />
                  <p className="text-xs font-black uppercase tracking-wider text-white">
                    {t.triggerSiteEmergencyAlarm}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingEmergencyDraft(null)}
                  className="p-1 text-rose-200 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-rose-100">
                  {t.exactLocationName}
                </label>
                <input
                  type="text"
                  value={pendingEmergencyDraft.locationName}
                  onChange={(e) =>
                    setPendingEmergencyDraft((prev) =>
                      prev ? { ...prev, locationName: e.target.value } : null
                    )
                  }
                  className="w-full rounded-xl bg-slate-950 border border-rose-400/50 px-3 py-2 text-xs text-white focus:outline-none focus:border-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-rose-100">
                  {t.emergencyType}
                </label>
                <div className="flex flex-wrap gap-1">
                  {EMERGENCY_TYPE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        setPendingEmergencyDraft((prev) =>
                          prev ? { ...prev, emergencyType: preset } : null
                        )
                      }
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                        pendingEmergencyDraft.emergencyType === preset
                          ? "bg-white text-rose-700 border-white"
                          : "bg-slate-950/80 text-rose-100 border-rose-500/40 hover:border-rose-300"
                      }`}
                    >
                      {translatePresetText(preset, uiLang)}
                    </button>
                  ))}
                </div>
              </div>

              <input
                type="text"
                value={pendingEmergencyDraft.note}
                onChange={(e) =>
                  setPendingEmergencyDraft((prev) =>
                    prev ? { ...prev, note: e.target.value } : null
                  )
                }
                placeholder={t.emergencyNotePlaceholder}
                className="w-full rounded-xl bg-slate-950 border border-rose-400/40 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-white"
              />

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPendingEmergencyDraft(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmTriggerEmergency}
                  className="flex-1 py-2.5 rounded-xl bg-white hover:bg-rose-50 text-xs font-black text-rose-700 shadow cursor-pointer"
                >
                  {t.sendAlarmAutoRoute}
                </button>
              </div>
            </div>
          )}

          {/* FLOATING CARD 1: CONFIRM DROPPED ROADBLOCK POINT */}
          {pendingBlockDraft && (
            <div className="absolute bottom-2 right-2 left-2 sm:bottom-4 sm:right-4 sm:left-auto sm:w-[350px] max-h-[calc(100dvh-16px)] overflow-y-auto z-40 rounded-2xl bg-slate-900/95 border border-red-500/60 p-3 sm:p-4 shadow-2xl backdrop-blur space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Ban className="w-4 h-4 text-red-400" />
                  <p className="text-xs font-extrabold uppercase tracking-wider text-white">
                    {t.placeRoadblockPoint}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingBlockDraft(null)}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-slate-300">
                  {t.locationRoadSection}{" "}
                  {pendingBlockDraft.snapped && (
                    <span className="text-emerald-400">{t.snappedToRoad}</span>
                  )}
                </label>
                <input
                  type="text"
                  value={pendingBlockDraft.roadName}
                  onChange={(e) =>
                    setPendingBlockDraft((prev) =>
                      prev ? { ...prev, roadName: e.target.value } : null
                    )
                  }
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-red-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setPendingBlockDraft((prev) =>
                      prev ? { ...prev, severity: "closed" } : null
                    )
                  }
                  className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    pendingBlockDraft.severity === "closed"
                      ? "bg-red-600 text-white shadow"
                      : "bg-slate-950 border border-slate-800 text-slate-400"
                  }`}
                >
                  {t.fullRoadblock}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPendingBlockDraft((prev) =>
                      prev ? { ...prev, severity: "caution" } : null
                    )
                  }
                  className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                    pendingBlockDraft.severity === "caution"
                      ? "bg-amber-500 text-slate-950 shadow"
                      : "bg-slate-950 border border-slate-800 text-slate-400"
                  }`}
                >
                  {t.cautionSlow}
                </button>
              </div>

              <div className="space-y-1.5">
                <input
                  type="text"
                  value={pendingBlockDraft.reason}
                  onChange={(e) =>
                    setPendingBlockDraft((prev) =>
                      prev ? { ...prev, reason: e.target.value } : null
                    )
                  }
                  placeholder={t.reasonBlockagePlaceholder}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-red-500"
                />
                <div className="flex flex-wrap gap-1">
                  {CLOSURE_REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        setPendingBlockDraft((prev) =>
                          prev ? { ...prev, reason: preset } : null
                        )
                      }
                      className="px-2 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[10px] text-slate-300 cursor-pointer"
                    >
                      {translatePresetText(preset, uiLang)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPendingBlockDraft(null)}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSaveBlockPin}
                  className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-extrabold text-white cursor-pointer"
                >
                  {t.saveRoadblock}
                </button>
              </div>
            </div>
          )}

          {/* FLOATING CARD 2: DRAW ALTERNATIVE ROUTE BUILDER */}
          {isDrawingAltRoute && (
            <div className="absolute bottom-2 right-2 left-2 sm:bottom-4 sm:right-4 sm:left-auto sm:w-[355px] max-h-[calc(100dvh-16px)] overflow-y-auto z-40 rounded-2xl bg-slate-900/95 border border-emerald-500/60 p-3 sm:p-4 shadow-2xl backdrop-blur space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Route className="w-4 h-4 text-emerald-400" />
                  <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
                    {t.drawAlternativeRouteTitle} ({draftAltWaypoints.length} {t.pts})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleToggleDrawAltRoute}
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {draftAltWaypoints.length >= 2 && (
                <p className="text-[11px] font-semibold text-emerald-300">
                  {t.estPrefix}{" "}
                  {translateEtaLabel(
                    formatSiteMetrics(polylineDistance(draftAltWaypoints))
                      .etaLabel,
                    uiLang
                  )}{" "}
                  (~
                  {
                    formatSiteMetrics(polylineDistance(draftAltWaypoints))
                      .meters
                  }{" "}
                  m)
                </p>
              )}

              <input
                type="text"
                value={draftCustomAltTitle}
                onChange={(e) => setDraftCustomAltTitle(e.target.value)}
                placeholder={t.routeNamePlaceholder}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />

              <select
                value={draftCustomAltZoneId}
                onChange={(e) => setDraftCustomAltZoneId(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="">{t.allAreasSiteWide}</option>
                {zoneNodes.map((z) => (
                  <option key={z.id} value={z.id}>
                    {t.targetPrefix} {translateLocationLabel(z.label, uiLang)}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={draftCustomAltNote}
                onChange={(e) => setDraftCustomAltNote(e.target.value)}
                placeholder={t.altNotePlaceholder}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />

              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={draftAltWaypoints.length === 0}
                  onClick={() =>
                    setDraftAltWaypoints((prev) => prev.slice(0, -1))
                  }
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  {t.undoPt}
                </button>
                <button
                  type="button"
                  disabled={draftAltWaypoints.length === 0}
                  onClick={() => setDraftAltWaypoints([])}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  {t.clear}
                </button>
                <button
                  type="button"
                  disabled={draftAltWaypoints.length < 2}
                  onClick={handleSaveCustomAltRoute}
                  className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-extrabold text-white cursor-pointer"
                >
                  {t.saveRoute}
                </button>
              </div>
            </div>
          )}

          {/* Toast feedback pill */}
          {toast && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full bg-[#07132c]/95 border border-sky-400/45 text-xs font-semibold text-white shadow-[0_0_20px_rgba(14,165,233,0.3)] backdrop-blur-md max-w-[90%] truncate">
              {toast}
            </div>
          )}
          </div>
        </main>
      </div>

      {/* MODALS */}
      <InstallGuideModal
        open={pwa.showIosGuide}
        isIos={pwa.isIos}
        uiLang={uiLang}
        onClose={() => pwa.setShowIosGuide(false)}
      />
      <UsersModal
        open={showUsersModal}
        profiles={profiles}
        currentUserEmail={currentUser.email}
        isCurrentUserMainAdmin={Boolean(currentUser.is_main_admin)}
        uiLang={uiLang}
        onUpdateRole={handleUpdateUserRole}
        onUpdateStatus={handleUpdateUserStatus}
        onClose={() => setShowUsersModal(false)}
      />
      <LayoutManagerModal
        open={showLayoutsModal}
        layouts={layouts}
        activeLayoutId={activeLayout?.id ?? ""}
        uiLang={uiLang}
        onActivateLayout={handleActivateLayout}
        onUploadLayout={handleUploadLayout}
        onClose={() => setShowLayoutsModal(false)}
      />
    </div>
  );
}
