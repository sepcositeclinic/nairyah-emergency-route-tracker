import type {
  EmergencyAlert,
  MapNode,
  Profile,
  RecommendedRoute,
  RoadBlockPin,
  RoadEdge,
  SiteLayout,
} from "@/types/database";

const DEMO_SVG_BLUEPRINT = `data:image/svg+xml;utf8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 680">
  <defs>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#1e293b" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="1200" height="680" fill="#0f172a"/>
  <rect width="1200" height="680" fill="url(#grid)"/>
  <rect x="40" y="40" width="1120" height="600" rx="14" fill="none" stroke="#334155" stroke-width="3" stroke-dasharray="10 6"/>
  <rect x="480" y="190" width="150" height="90" rx="10" fill="#450a0a" stroke="#ef4444" stroke-width="2"/>
  <text x="555" y="240" text-anchor="middle" fill="#fecaca" font-family="sans-serif" font-size="13" font-weight="bold">OFFICE AREA &amp; CLINIC</text>
  <rect x="680" y="140" width="190" height="100" rx="10" fill="#1e293b" stroke="#475569" stroke-width="2"/>
  <text x="775" y="195" text-anchor="middle" fill="#cbd5e1" font-family="sans-serif" font-size="13" font-weight="bold">POWER BLOCK (A/B)</text>
  <rect x="920" y="140" width="190" height="100" rx="10" fill="#1e293b" stroke="#475569" stroke-width="2"/>
  <text x="1015" y="195" text-anchor="middle" fill="#cbd5e1" font-family="sans-serif" font-size="13" font-weight="bold">GT / STG ISLAND</text>
  <rect x="200" y="390" width="160" height="100" rx="10" fill="#1e293b" stroke="#475569" stroke-width="2"/>
  <text x="280" y="445" text-anchor="middle" fill="#cbd5e1" font-family="sans-serif" font-size="13" font-weight="bold">BATCHING PLANT</text>
  <rect x="400" y="340" width="160" height="140" rx="10" fill="#1e293b" stroke="#475569" stroke-width="2"/>
  <text x="480" y="415" text-anchor="middle" fill="#cbd5e1" font-family="sans-serif" font-size="13" font-weight="bold">DOOSAN / SPECO YARDS</text>
  <rect x="920" y="460" width="190" height="100" rx="10" fill="#1e293b" stroke="#475569" stroke-width="2"/>
  <text x="1015" y="515" text-anchor="middle" fill="#cbd5e1" font-family="sans-serif" font-size="13" font-weight="bold">SUBSTATION / SWITCHYARD</text>
  <text x="600" y="30" text-anchor="middle" fill="#94a3b8" font-family="sans-serif" font-size="14" font-weight="bold">NAIRYAH EMERGENCY ROUTE TRACKER — CLEAN SCHEMATIC</text>
</svg>
`)}`;

export const DEMO_LAYOUT_ID_PDF = "11111111-1111-4111-8111-111111111111";
export const DEMO_LAYOUT_ID_GRID = "22222222-2222-4222-8222-222222222222";

export const DEMO_PROFILES: Profile[] = [
  {
    id: "demo-admin-1",
    email: "doctor@nairayah1-site.com",
    full_name: "Dr. Project Medical Lead",
    department: "Site Medical Clinic (Main Admin)",
    role: "admin",
    status: "approved",
    is_main_admin: true,
    created_at: new Date(Date.now() - 86400_000 * 7).toISOString(),
  },
  {
    id: "demo-admin-2",
    email: "co.admin@nairayah1-site.com",
    full_name: "Site Operations Co-Admin",
    department: "Project Management (Admin)",
    role: "admin",
    status: "approved",
    is_main_admin: false,
    created_at: new Date(Date.now() - 86400_000 * 6).toISOString(),
  },
  {
    id: "demo-safety-1",
    email: "safety.lead@nairayah1-site.com",
    full_name: "HSE Safety Officer",
    department: "HSE / Site Safety Team",
    role: "safety",
    status: "approved",
    is_main_admin: false,
    created_at: new Date(Date.now() - 86400_000 * 5).toISOString(),
  },
  {
    id: "demo-medical-1",
    email: "ambulance.crew@nairayah1-site.com",
    full_name: "Emergency Ambulance Team",
    department: "Medical / Ambulance Team",
    role: "medical",
    status: "approved",
    is_main_admin: false,
    created_at: new Date(Date.now() - 86400_000 * 3).toISOString(),
  },
  {
    id: "demo-pending-1",
    email: "new.safety.officer@nairayah1-site.com",
    full_name: "Tariq Al-Harbi (New Staff)",
    department: "HSE / Site Safety Team",
    role: "safety",
    status: "pending",
    is_main_admin: false,
    created_at: new Date(Date.now() - 3600_000 * 2).toISOString(),
  },
];

export const DEMO_LAYOUTS: SiteLayout[] = [
  {
    id: DEMO_LAYOUT_ID_PDF,
    name: "Nairyah EPC Master Layout v3.2 (PDF)",
    image_url: `${process.env.NEXT_PUBLIC_BASE_PATH || ""}/maps/nairayah-epc-map.png`,
    is_active: true,
    uploaded_by_email: "doctor@nairayah1-site.com",
    created_at: new Date(Date.now() - 3600_000 * 12).toISOString(),
  },
  {
    id: DEMO_LAYOUT_ID_GRID,
    name: "Nairyah Clean Schematic Grid",
    image_url: DEMO_SVG_BLUEPRINT,
    is_active: false,
    uploaded_by_email: "doctor@nairayah1-site.com",
    created_at: new Date(Date.now() - 86400_000 * 4).toISOString(),
  },
];

/**
 * 100% Orthogonal CAD-aligned road network traced directly from the
 * Nairyah EPC Master Layout v3.2 PDF (`public/maps/nairayah-epc-map.png`, 1538x871).
 * Every road segment follows the real paved corridors with zero diagonal cut-throughs.
 */
function createNodesForLayout(layoutId: string): MapNode[] {
  const prefix = layoutId.slice(0, 8);
  const rawNodes: [string, number, number, string, "clinic" | "intersection" | "zone"][] = [
    // Fixed Origin: Site Medical Clinic inside the Main Office Area
    ["node-clinic", 49.5, 36.2, "Site Clinic (Main Office)", "clinic"],

    // Main North-South Spine Road (x = 54.2)
    ["node-north-gate", 54.2, 10.5, "North Security Gate (IPP1-2)", "zone"],
    ["node-camp-n", 54.2, 14.0, "North Camp & Gate (TCS1-1)", "zone"],
    ["node-jct-camp-mid", 54.2, 24.4, "Subcontractor Camp Spine Jct", "intersection"],
    ["node-plant-n", 54.2, 30.2, "North Plant Gate Jct", "intersection"],
    ["node-spine-m", 54.2, 41.8, "Main Spine Center Jct", "intersection"],
    ["node-jct-spine-wgate", 54.2, 43.4, "Plant West Gate Spine Jct", "intersection"],
    ["node-jct-st-n-e", 54.2, 46.8, "Storage North Spine Jct", "intersection"],
    ["node-spine-st", 54.2, 56.0, "Central Storage Spine Jct", "intersection"],
    ["node-spine-s", 54.2, 77.4, "South Plant Spine Jct", "intersection"],
    ["node-6465-e", 54.2, 90.4, "HWY 6465 Spine Jct", "intersection"],

    // West Camp, Office & Reserved Area Roads
    ["node-camp-e", 49.5, 14.0, "North Camp (East)", "zone"],
    ["node-camp-w", 43.0, 14.0, "North Camp (West)", "zone"],
    ["node-sub-camp", 48.0, 24.4, "Subcontractor Camp", "zone"],
    ["node-main-office", 49.5, 33.4, "Main Office Area", "zone"],
    ["node-office-s", 49.5, 41.8, "Office & Clinic Exit Jct", "intersection"],
    ["node-jct-admin", 43.5, 41.8, "Admin & Mess Hall Jct", "intersection"],
    ["node-admin-mess", 43.5, 36.5, "Admin & Mess Hall", "zone"],
    ["node-west-off", 39.8, 41.8, "West Camp Access Jct", "intersection"],
    ["node-reserved", 36.2, 41.8, "West Reserved Area", "zone"],
    ["node-west-gate", 39.8, 44.4, "West Security Gate", "zone"],
    ["node-temp-workshop", 45.8, 44.4, "Temp Workshop Yard", "zone"],

    // Storage Yards North Road (y = 46.8) & South Road (y = 87.2)
    ["node-jct-st-n-w", 34.0, 46.8, "HRSG Storage NW Jct", "intersection"],
    ["node-jct-st-n-1", 36.9, 46.8, "ACC Storage North Jct", "intersection"],
    ["node-jct-st-n-2", 39.8, 46.8, "Doosan Gate Jct", "intersection"],
    ["node-jct-st-n-3", 42.8, 46.8, "General Storage North Jct", "intersection"],
    ["node-jct-st-n-4", 45.8, 46.8, "BOP Storage North Jct", "intersection"],
    ["node-jct-st-n-5", 48.8, 46.8, "SPECO III Gate Jct", "intersection"],
    ["node-jct-st-n-6", 51.6, 46.8, "Steel Storage NE Jct", "intersection"],

    ["node-jct-st-s-w", 34.0, 87.2, "HRSG Storage SW Jct", "intersection"],
    ["node-jct-st-s-1", 36.9, 87.2, "ACC Storage South Jct", "intersection"],
    ["node-jct-st-s-2", 39.8, 87.2, "Doosan Storage South Jct", "intersection"],
    ["node-jct-st-s-3", 42.8, 87.2, "General Storage South Jct", "intersection"],
    ["node-jct-st-s-4", 45.8, 87.2, "BOP Storage South Jct", "intersection"],
    ["node-jct-st-s-5", 48.8, 87.2, "SPECO III South Jct", "intersection"],
    ["node-jct-st-s-6", 51.6, 87.2, "Steel Storage SE Jct", "intersection"],
    ["node-jct-st-e-mid", 51.6, 77.4, "Storage East Exit Jct", "intersection"],

    // Storage Yard Named Zones (along real vertical paved aisles)
    ["node-doosan-gate", 39.8, 49.5, "Doosan Gate", "zone"],
    ["node-speco-gate", 48.8, 49.5, "SPECO III Gate", "zone"],
    ["node-hrsg-storage", 34.0, 66.0, "HRSG Storage", "zone"],
    ["node-acc-storage", 36.9, 66.0, "ACC Storage", "zone"],
    ["node-doosan", 39.8, 60.0, "Doosan Storage Yard", "zone"],
    ["node-gtg-storage", 39.8, 68.5, "GTG / STG Storage", "zone"],
    ["node-other-storage", 42.8, 66.0, "General Storage", "zone"],
    ["node-bop-storage", 45.8, 66.0, "BOP Storage", "zone"],
    ["node-speco", 48.8, 60.0, "SPECO III Storage Yard", "zone"],
    ["node-steel-storage", 51.6, 66.0, "Steel Storage", "zone"],

    // HWY 6465 Access Road (y = 90.4) & Batching Plant
    ["node-6465-road", 11.5, 90.4, "HWY 6465 Main Gate", "zone"],
    ["node-tcs1-3", 23.0, 90.4, "HWY 6465 Checkpoint (TCS1-3)", "zone"],
    ["node-6465-bat", 26.8, 90.4, "Batching HWY 6465 Jct", "intersection"],
    ["node-batching", 26.8, 65.5, "Batching Plant", "zone"],
    ["node-ip4-gate", 58.0, 90.4, "South Gate (IP-4)", "zone"],

    // IPP1-2 West Laydown & MECH Yards (off-road laydown yards -> curb drop-off + yellow walk)
    ["node-ipp12-concrete", 57.6, 14.0, "IPP1-2 Concrete Yard", "zone"],
    ["node-ipp12-precast", 57.6, 22.0, "IPP1-2 Precast Yard", "zone"],
    ["node-west-parking", 57.6, 35.0, "West Site Parking", "zone"],
    ["node-mech-c", 57.6, 49.0, "MECH-C Yard", "zone"],
    ["node-mech-d", 57.6, 52.5, "MECH-D Yard", "zone"],
    ["node-mech-e", 57.6, 56.0, "MECH-E Yard", "zone"],
    ["node-mech-f", 57.6, 59.5, "MECH-F Yard", "zone"],

    // Main Plant Outer Perimeter Ring (North y=9.6, West x=60.8, East x=96.3, South y=80.5)
    ["node-jct-pl-nw", 60.8, 9.6, "Plant NW Perimeter Jct", "intersection"],
    ["node-jct-pl-n1", 70.2, 9.6, "Plant North Ring West Jct", "intersection"],
    ["node-jct-pl-n2", 80.2, 9.6, "Plant North Ring Mid Jct", "intersection"],
    ["node-jct-pl-n3", 83.4, 9.6, "GT Island North Ring Jct", "intersection"],
    ["node-jct-pl-ne-in", 94.3, 9.6, "Plant NE Inner Jct", "intersection"],
    ["node-ne-corner", 96.3, 9.6, "NE Corner (IPP1-1)", "zone"],

    // Plant North Avenue (y = 30.2)
    ["node-ipp1-2", 60.8, 30.2, "IPP1-2 West Laydown", "zone"],
    ["node-jct-p29-63", 63.2, 30.2, "Civil/EL&IC West Jct", "intersection"],
    ["node-jct-p29-65", 65.5, 30.2, "EL&I&C-B Jct", "intersection"],
    ["node-power-blk", 70.2, 30.2, "Power Block (Pkg A/B)", "zone"],
    ["node-jct-p29-73", 73.2, 30.2, "MECH-B Jct", "intersection"],
    ["node-jct-p29-75", 75.6, 30.2, "Mid Plant North Jct", "intersection"],
    ["node-jct-p29-77", 77.6, 30.2, "MECH-A Jct", "intersection"],
    ["node-jct-p29-80", 80.2, 30.2, "HRSG West Jct", "intersection"],
    ["node-gt-island", 83.4, 30.2, "GT / STG Island (IPP1-1)", "zone"],
    ["node-jct-p29-88", 88.8, 30.2, "STG Aux North Jct", "intersection"],
    ["node-jct-p29-94", 94.3, 30.2, "East Inner North Jct", "intersection"],
    ["node-east-n", 96.3, 30.2, "East Road North Jct", "intersection"],

    // Plant Central Avenue (y = 43.4)
    ["node-west-gt", 60.8, 43.4, "Plant West Gate Jct", "intersection"],
    ["node-jct-p43-65", 65.5, 43.4, "Plant NW Aux Jct", "intersection"],
    ["node-plant-c", 70.2, 43.4, "Central Plant Jct", "intersection"],
    ["node-jct-p43-75", 75.6, 43.4, "Central East Plant Jct", "intersection"],
    ["node-jct-p43-83", 83.4, 43.4, "Cooling Tower West Jct", "intersection"],
    ["node-cooling", 88.8, 43.4, "Cooling Tower (CW)", "zone"],
    ["node-jct-p43-94", 94.3, 43.4, "East Inner Mid Jct", "intersection"],
    ["node-east-m", 96.3, 43.4, "East Road Mid Jct", "intersection"],

    // Plant Mid-South Avenue (y = 56.0)
    ["node-jct-p56-60", 60.8, 56.0, "Plant West Mid-South Jct", "intersection"],
    ["node-jct-p56-66", 66.5, 56.0, "WTP North Jct", "intersection"],
    ["node-jct-p56-70", 70.2, 56.0, "CCR / WTP Spine Jct", "intersection"],
    ["node-jct-p56-75", 75.6, 56.0, "GIS / Evap Pond Jct", "intersection"],
    ["node-jct-p56-79", 79.2, 56.0, "Water Pump Jct", "intersection"],
    ["node-jct-p56-83", 83.4, 56.0, "Cooling South Jct", "intersection"],
    ["node-jct-p56-86", 86.6, 56.0, "Switchyard North Jct", "intersection"],
    ["node-jct-p56-94", 94.3, 56.0, "East Inner South-Mid Jct", "intersection"],

    // Plant South Avenue (y = 77.4) & South Perimeter (y = 80.5)
    ["node-ipp1-3", 60.8, 77.4, "South Plant Gate (IPP1-3)", "zone"],
    ["node-tank-farm", 70.2, 77.4, "Fuel Tank Farm & WTP Gate", "zone"],
    ["node-jct-p77-80", 80.2, 77.4, "Evap Ponds South Jct", "intersection"],
    ["node-jct-p77-86", 86.6, 77.4, "Switchyard SW Jct", "intersection"],
    ["node-substation", 90.5, 77.4, "Substation South Gate", "zone"],
    ["node-jct-p77-94", 94.3, 77.4, "East Inner South Jct", "intersection"],
    ["node-east-s", 96.3, 77.4, "East Road South Jct", "intersection"],
    ["node-se-corner", 96.3, 80.5, "SE Corner (IPP1-4)", "zone"],
    ["node-jct-pl-sw", 60.8, 80.5, "Plant SW Perimeter Jct", "intersection"],

    // North Subcontractor Yards & GT/STG Units (off-road interior pads -> curb drop-off + yellow walk)
    ["node-jct-sub-rd", 63.2, 20.5, "Subcontractor Yards West Jct", "intersection"],
    ["node-jct-sub-67", 67.2, 20.5, "Civil Pkg-A Jct", "intersection"],
    ["node-jct-sub-70", 70.2, 20.5, "Subcontractor Yards Mid Jct", "intersection"],
    ["node-jct-sub-75", 75.0, 20.5, "Civil Pkg-B Jct", "intersection"],
    ["node-jct-sub-80", 80.2, 20.5, "Subcontractor Yards East Jct", "intersection"],
    ["node-cv-lab", 63.2, 17.5, "CV Lab (Civil Lab)", "zone"],
    ["node-civil-a", 67.2, 16.5, "Civil Pkg-A Yard", "zone"],
    ["node-civil-b", 75.0, 16.5, "Civil Pkg-B Yard", "zone"],
    ["node-elec-b", 65.5, 25.5, "EL&I&C-B Yard", "zone"],
    ["node-elec-a", 68.8, 25.5, "EL&I&C-A Yard", "zone"],
    ["node-mech-b", 73.2, 25.5, "MECH-B Yard", "zone"],
    ["node-mech-a", 77.6, 25.5, "MECH-A Yard", "zone"],
    ["node-hrsg-boiler", 81.8, 20.5, "HRSG / Boiler Area", "zone"],
    ["node-gt-u1", 89.2, 15.5, "GT / STG Unit 1", "zone"],
    ["node-gt-u2", 89.2, 22.5, "GT / STG Unit 2", "zone"],
    ["node-jct-gt-u1", 83.4, 15.5, "GT Unit 1 West Access", "intersection"],
    ["node-jct-gt-u2", 83.4, 22.5, "GT Unit 2 West Access", "intersection"],
    ["node-jct-gt-e1", 94.3, 15.5, "GT Unit 1 East Access", "intersection"],
    ["node-jct-gt-e2", 94.3, 22.5, "GT Unit 2 East Access", "intersection"],

    // Mid-Plant Buildings
    ["node-plant-aux", 65.5, 38.0, "Plant NW Aux / Admin", "zone"],
    ["node-plant-wh", 75.6, 36.5, "Plant Warehouse", "zone"],
    ["node-stg-aux", 88.8, 33.8, "STG Aux Building", "zone"],
    ["node-east-aux", 94.3, 41.0, "East Switchgear (SWG)", "zone"],
    ["node-ctrl-bldg", 70.2, 50.5, "CCR (Control Room)", "zone"],
    ["node-gis-bldg", 73.2, 50.5, "GIS Building (Elec)", "zone"],
    ["node-pump-yard", 79.2, 50.5, "Water Pump & Tanks", "zone"],

    // South Plant Facilities
    ["node-water-plant", 66.5, 66.0, "WTP (Water Plant)", "zone"],
    ["node-pond-w", 75.6, 66.5, "West Evap Pond", "zone"],
    ["node-pond-e", 83.4, 66.5, "East Evap Pond", "zone"],
    ["node-switchyard-main", 90.5, 66.5, "380kV GIS Switchyard", "zone"],
  ];

  return rawNodes.map(([idSuffix, x_percent, y_percent, label, node_type]) => ({
    id: `${prefix}-${idSuffix}`,
    layout_id: layoutId,
    x_percent,
    y_percent,
    label,
    node_type,
  }));
}

function createEdgesForLayout(layoutId: string): RoadEdge[] {
  const prefix = layoutId.slice(0, 8);
  const nowIso = new Date(Date.now() - 18 * 60_000).toISOString();
  const earlierIso = new Date(Date.now() - 3 * 3600_000).toISOString();

  // [idSuffix, fromSuffix, toSuffix, roadName, status?, isSafetyRec?, reason?]
  const rawEdges: [
    string,
    string,
    string,
    string,
    ("open" | "caution" | "closed")?,
    boolean?,
    (string | null)?,
  ][] = [
    // Clinic & Office Area (real paved roads only; off-road buildings use yellow foot approach)
    ["edge-clinic-exit", "node-clinic", "node-office-s", "Office Clinic Exit Road", "open", true],
    ["edge-office-spine", "node-office-s", "node-spine-m", "Office Main Access Road", "open", true],
    ["edge-camp-s-e", "node-office-s", "node-jct-admin", "Camp South Road (East)"],
    ["edge-camp-s-w", "node-jct-admin", "node-west-off", "Camp South Road (West)"],
    ["edge-west-gate", "node-west-off", "node-west-gate", "West Security Gate Road"],
    ["edge-wgate-st", "node-west-gate", "node-jct-st-n-2", "West Gate to Storage Link"],

    // Main North-South Spine Road (x = 54.2)
    ["edge-ngate-camp", "node-north-gate", "node-camp-n", "North Security Gate Road"],
    ["edge-spine-1", "node-camp-n", "node-jct-camp-mid", "North Camp Spine Road"],
    ["edge-spine-2", "node-jct-camp-mid", "node-plant-n", "Mid Camp Spine Road"],
    ["edge-spine-3", "node-plant-n", "node-spine-m", "Office-to-North-Gate Spine", "open", true],
    ["edge-spine-4", "node-spine-m", "node-jct-spine-wgate", "Main Spine West Gate Approach"],
    ["edge-spine-5", "node-jct-spine-wgate", "node-jct-st-n-e", "Storage North Spine"],
    ["edge-spine-6", "node-jct-st-n-e", "node-spine-st", "Central Storage Spine"],
    ["edge-spine-7", "node-spine-st", "node-spine-s", "South Storage Spine"],
    ["edge-spine-8", "node-spine-s", "node-6465-e", "6465 Connector Spine"],

    // HWY 6465 Main Access Highway (y = 90.4) & Batching Plant
    ["edge-6465-w", "node-6465-road", "node-tcs1-3", "HWY 6465 Access Road (West)"],
    ["edge-6465-m", "node-tcs1-3", "node-6465-bat", "HWY 6465 Access Road (Mid)"],
    ["edge-6465-e", "node-6465-bat", "node-6465-e", "HWY 6465 Access Road (East)"],
    ["edge-ip4", "node-6465-e", "node-ip4-gate", "South Gate (IP-4) Access"],
    ["edge-batching", "node-6465-bat", "node-batching", "Batching Plant Access Road"],

    // Storage Yards North Road (y = 46.8)
    ["edge-stn-1", "node-jct-st-n-w", "node-jct-st-n-1", "Storage North Road (West)"],
    ["edge-stn-2", "node-jct-st-n-1", "node-jct-st-n-2", "Storage North Road"],
    ["edge-stn-3", "node-jct-st-n-2", "node-jct-st-n-3", "Storage North Road"],
    ["edge-stn-4", "node-jct-st-n-3", "node-jct-st-n-4", "Storage North Road"],
    ["edge-stn-5", "node-jct-st-n-4", "node-jct-st-n-5", "Storage North Road"],
    ["edge-stn-6", "node-jct-st-n-5", "node-jct-st-n-6", "Storage North Road"],
    ["edge-stn-7", "node-jct-st-n-6", "node-jct-st-n-e", "Storage North Road (East)"],

    // Storage Yards South Road (y = 87.2)
    ["edge-sts-1", "node-jct-st-s-w", "node-jct-st-s-1", "Storage South Road (West)"],
    ["edge-sts-2", "node-jct-st-s-1", "node-jct-st-s-2", "Storage South Road"],
    ["edge-sts-3", "node-jct-st-s-2", "node-jct-st-s-3", "Storage South Road"],
    ["edge-sts-4", "node-jct-st-s-3", "node-jct-st-s-4", "Storage South Road"],
    ["edge-sts-5", "node-jct-st-s-4", "node-jct-st-s-5", "Storage South Road"],
    ["edge-sts-6", "node-jct-st-s-5", "node-jct-st-s-6", "Storage South Road"],

    // Storage Yards Vertical Aisles (6 real parallel paved aisles)
    ["edge-st-hrsg-n", "node-jct-st-n-w", "node-hrsg-storage", "HRSG Storage Aisle (North)"],
    ["edge-st-hrsg-s", "node-hrsg-storage", "node-jct-st-s-w", "HRSG Storage Aisle (South)"],
    ["edge-st-acc-n", "node-jct-st-n-1", "node-acc-storage", "ACC Storage Aisle (North)"],
    ["edge-st-acc-s", "node-acc-storage", "node-jct-st-s-1", "ACC Storage Aisle (South)"],
    ["edge-st-doo-g", "node-jct-st-n-2", "node-doosan-gate", "Doosan Gate Entry"],
    ["edge-st-doo-n", "node-doosan-gate", "node-doosan", "Doosan Storage Aisle (North)"],
    ["edge-st-doo-m", "node-doosan", "node-gtg-storage", "Doosan / GTG Storage Aisle"],
    ["edge-st-doo-s", "node-gtg-storage", "node-jct-st-s-2", "GTG Storage Aisle (South)"],
    ["edge-st-gen-n", "node-jct-st-n-3", "node-other-storage", "General Storage Aisle (North)"],
    ["edge-st-gen-s", "node-other-storage", "node-jct-st-s-3", "General Storage Aisle (South)"],
    ["edge-st-bop-n", "node-jct-st-n-4", "node-bop-storage", "BOP Storage Aisle (North)"],
    ["edge-st-bop-s", "node-bop-storage", "node-jct-st-s-4", "BOP Storage Aisle (South)"],
    ["edge-st-spe-g", "node-jct-st-n-5", "node-speco-gate", "SPECO III Gate Entry"],
    ["edge-st-spe-n", "node-speco-gate", "node-speco", "SPECO III Aisle (North)"],
    ["edge-st-spe-s", "node-speco", "node-jct-st-s-5", "SPECO III Aisle (South)"],
    ["edge-st-stl-n", "node-jct-st-n-6", "node-steel-storage", "Steel Storage Aisle (North)"],
    ["edge-st-stl-m", "node-steel-storage", "node-jct-st-e-mid", "Steel Storage Aisle (South)"],
    ["edge-st-stl-s", "node-jct-st-e-mid", "node-jct-st-s-6", "Steel Storage SE Link"],
    ["edge-st-exit", "node-jct-st-e-mid", "node-spine-s", "Storage South Exit Link"],

    // North Plant Gate Crossing (single clean paved road; MECH-C/D/E/F & IPP1-2 laydown yards are off-road)
    ["edge-ngate-cross", "node-plant-n", "node-ipp1-2", "North Plant Gate Access", "open", true],

    // Main Plant Outer Perimeter Ring
    ["edge-ring-n1", "node-jct-pl-nw", "node-jct-pl-n1", "Plant North Perimeter (West)"],
    ["edge-ring-n2", "node-jct-pl-n1", "node-jct-pl-n2", "Plant North Perimeter (Mid)"],
    ["edge-ring-n3", "node-jct-pl-n2", "node-jct-pl-n3", "Plant North Perimeter (HRSG)"],
    ["edge-ring-n4", "node-jct-pl-n3", "node-jct-pl-ne-in", "Plant North Perimeter (GT)"],
    ["edge-ring-n5", "node-jct-pl-ne-in", "node-ne-corner", "NE Corner (IPP1-1) Link"],

    ["edge-ring-w1", "node-jct-pl-nw", "node-ipp1-2", "Plant West Perimeter (North)"],
    ["edge-ring-w2", "node-ipp1-2", "node-west-gt", "Plant West Perimeter (Upper Mid)"],
    ["edge-ring-w3", "node-west-gt", "node-jct-p56-60", "Plant West Perimeter (Lower Mid)"],
    ["edge-ring-w4", "node-jct-p56-60", "node-ipp1-3", "Plant West Perimeter (South)"],
    ["edge-ring-w5", "node-ipp1-3", "node-jct-pl-sw", "Plant SW Corner Link"],

    ["edge-ring-e1", "node-ne-corner", "node-east-n", "East Perimeter Road (Far North)"],
    ["edge-ring-e2", "node-east-n", "node-east-m", "East Perimeter Road (North)"],
    ["edge-ring-e3", "node-east-m", "node-east-s", "East Perimeter Road (South)"],
    ["edge-ring-e4", "node-east-s", "node-se-corner", "SE Corner (IPP1-4) Link"],

    ["edge-ring-s", "node-jct-pl-sw", "node-se-corner", "Plant South Outer Perimeter"],

    // Plant North Avenue (y = 30.2 — Safety-Recommended Bypass)
    ["edge-p29-1", "node-ipp1-2", "node-jct-p29-63", "Power Block North Corridor (West)", "open", true],
    ["edge-p29-2", "node-jct-p29-63", "node-jct-p29-65", "Power Block North Corridor", "open", true],
    ["edge-p29-3", "node-jct-p29-65", "node-power-blk", "Power Block North Corridor", "open", true],
    ["edge-p29-4", "node-power-blk", "node-jct-p29-73", "Power Block North Corridor (Mid)", "open", true],
    ["edge-p29-5", "node-jct-p29-73", "node-jct-p29-75", "Power Block North Corridor (East)", "open", true],
    ["edge-p29-6", "node-jct-p29-75", "node-jct-p29-77", "HRSG South Corridor (West)", "open", true],
    ["edge-p29-7", "node-jct-p29-77", "node-jct-p29-80", "HRSG South Corridor (East)", "open", true],
    ["edge-p29-8", "node-jct-p29-80", "node-gt-island", "GT/STG South Corridor (West)", "open", true],
    ["edge-p29-9", "node-gt-island", "node-jct-p29-88", "GT/STG South Corridor (Mid)"],
    ["edge-p29-10", "node-jct-p29-88", "node-jct-p29-94", "GT/STG South Corridor (East)"],
    ["edge-p29-11", "node-jct-p29-94", "node-east-n", "IPP1-1 East Road Link"],

    // Plant Central Avenue (y = 43.4 — Demo CLOSED road at Main Plant West Gate)
    [
      "edge-west-gate-closed",
      "node-jct-spine-wgate",
      "node-west-gt",
      "Main Plant West Gate Road",
      "closed",
      false,
      "Heavy crane lifting & trench work — closed until 18:00",
    ],
    ["edge-p43-1", "node-west-gt", "node-jct-p43-65", "Central Plant Avenue (West)"],
    ["edge-p43-2", "node-jct-p43-65", "node-plant-c", "Central Plant Avenue (West-Mid)"],
    ["edge-p43-3", "node-plant-c", "node-jct-p43-75", "Central Plant Avenue (Mid)"],
    ["edge-p43-4", "node-jct-p43-75", "node-jct-p43-83", "Central Plant Avenue (East)"],
    ["edge-p43-east", "node-jct-p43-94", "node-east-m", "East Mid Gate Link"],

    // Plant Mid-South Avenue (y = 56.0)
    ["edge-p56-1", "node-jct-p56-60", "node-jct-p56-66", "Mid-South Plant Avenue (West)"],
    ["edge-p56-2", "node-jct-p56-66", "node-jct-p56-70", "Mid-South Plant Avenue (WTP)"],
    ["edge-p56-3", "node-jct-p56-70", "node-jct-p56-75", "Mid-South Plant Avenue (CCR)"],
    ["edge-p56-4", "node-jct-p56-75", "node-jct-p56-79", "Mid-South Plant Avenue (Pumps)"],
    ["edge-p56-5", "node-jct-p56-79", "node-jct-p56-83", "Mid-South Plant Avenue (Cooling)"],
    ["edge-p56-6", "node-jct-p56-83", "node-jct-p56-86", "Mid-South Plant Avenue (East)"],
    ["edge-p56-7", "node-jct-p56-86", "node-jct-p56-94", "Mid-South Plant Avenue (Switchyard)"],

    // Plant South Avenue (y = 77.4)
    ["edge-sgate-in", "node-spine-s", "node-ipp1-3", "South Plant Gate Entry"],
    [
      "edge-p77-1",
      "node-ipp1-3",
      "node-tank-farm",
      "South Plant Road (West)",
      "caution",
      false,
      "Single lane open — underground cable excavation on shoulder",
    ],
    ["edge-p77-2", "node-tank-farm", "node-jct-p77-80", "South Plant Road (Ponds)"],
    ["edge-p77-3", "node-jct-p77-80", "node-jct-p77-86", "South Plant Road (East Ponds)"],
    ["edge-p77-4", "node-jct-p77-86", "node-substation", "Substation South Approach"],
    ["edge-p77-5", "node-substation", "node-jct-p77-94", "Substation East Link"],
    ["edge-p77-6", "node-jct-p77-94", "node-east-s", "South East Gate Link"],

    // Plant Internal North-South Avenues
    ["edge-ns70-1", "node-power-blk", "node-plant-c", "Plant Central Spine (North)"],
    ["edge-ns70-2", "node-plant-c", "node-ctrl-bldg", "CCR West Spine"],
    ["edge-ns70-3", "node-ctrl-bldg", "node-jct-p56-70", "CCR South Spine"],
    ["edge-ns70-4", "node-jct-p56-70", "node-tank-farm", "WTP East Spine"],

    ["edge-ns75-1", "node-jct-p29-75", "node-plant-wh", "Plant Warehouse Spine (North)"],
    ["edge-ns75-2", "node-plant-wh", "node-jct-p43-75", "Plant Warehouse Spine (South)"],
    ["edge-ns75-3", "node-jct-p43-75", "node-jct-p56-75", "GIS / Pump Spine"],

    ["edge-ns80-1", "node-jct-pl-n2", "node-jct-sub-80", "HRSG West Road (North)"],
    ["edge-ns80-2", "node-jct-sub-80", "node-jct-p29-80", "HRSG West Road (South)"],

    ["edge-ns83-1", "node-jct-pl-n3", "node-jct-gt-u1", "GT Island West Road (North)"],
    ["edge-ns83-2", "node-jct-gt-u1", "node-jct-gt-u2", "GT Island West Road (Mid)"],
    ["edge-ns83-3", "node-jct-gt-u2", "node-gt-island", "GT Island West Road (South)"],
    ["edge-ns83-4", "node-gt-island", "node-jct-p43-83", "Cooling Tower West Road", "open", true],
    ["edge-ns83-5", "node-jct-p43-83", "node-jct-p56-83", "Cooling-to-Ponds Road"],

    ["edge-ns86-1", "node-jct-p56-86", "node-jct-p77-86", "380kV Switchyard West Road"],

    ["edge-ns94-1", "node-jct-pl-ne-in", "node-jct-gt-e1", "GT Island East Road (North)"],
    ["edge-ns94-2", "node-jct-gt-e1", "node-jct-gt-e2", "GT Island East Road (Mid)"],
    ["edge-ns94-3", "node-jct-gt-e2", "node-jct-p29-94", "GT Island East Road (South)"],
    ["edge-ns94-4", "node-jct-p29-94", "node-east-aux", "East Plant Inner Road (North)"],
    ["edge-ns94-5", "node-east-aux", "node-jct-p43-94", "East Switchgear Inner Road"],
    ["edge-ns94-6", "node-jct-p43-94", "node-jct-p56-94", "East Plant Inner Road (Mid)"],
    ["edge-ns94-7", "node-jct-p56-94", "node-jct-p77-94", "380kV Switchyard East Road"],

    // North Subcontractor Yards Internal Road (y = 20.5) — interior yards & plant pads are off-road
    ["edge-sub-w", "node-jct-p29-63", "node-jct-sub-rd", "Civil / EL&IC West Road"],
    ["edge-sub-1", "node-jct-sub-rd", "node-jct-sub-67", "Subcontractor Yards Road (West)"],
    ["edge-sub-2", "node-jct-sub-67", "node-jct-sub-70", "Subcontractor Yards Road"],
    ["edge-sub-3", "node-jct-sub-70", "node-jct-sub-75", "Subcontractor Yards Road"],
    ["edge-sub-4", "node-jct-sub-75", "node-jct-sub-80", "Subcontractor Yards Road (East)"],
    ["edge-sub-n", "node-jct-pl-n1", "node-jct-sub-70", "Civil Yards Center Road"],
    ["edge-sub-s", "node-jct-sub-70", "node-power-blk", "Civil Yards South Road"],
  ];

  return rawEdges.map(
    ([
      idSuffix,
      fromSuffix,
      toSuffix,
      roadName,
      status = "open",
      isSafetyRec = false,
      reason = null,
    ]) => ({
      id: `${prefix}-${idSuffix}`,
      layout_id: layoutId,
      from_node_id: `${prefix}-${fromSuffix}`,
      to_node_id: `${prefix}-${toSuffix}`,
      road_name: roadName,
      status,
      is_safety_recommended: isSafetyRec,
      reason,
      updated_by_email:
        status !== "open" || isSafetyRec
          ? "safety.lead@nairayah1-site.com"
          : "doctor@nairayah1-site.com",
      updated_at: status !== "open" || isSafetyRec ? nowIso : earlierIso,
    })
  );
}

/**
 * Ensures every road corridor between two junctions/endpoints has at least 2 segments
 * (and 3–4 segments for very long straight spans > 24 / > 36 normalized units),
 * while leaving corridors that are already split into 2+ segments untouched.
 */
function buildDenseLayoutGraph(layoutId: string): {
  nodes: MapNode[];
  edges: RoadEdge[];
  edgeIdMap: Map<string, string[]>;
} {
  const baseNodes = createNodesForLayout(layoutId);
  const baseEdges = createEdgesForLayout(layoutId);
  const nodeMap = new Map<string, MapNode>(baseNodes.map((n) => [n.id, n]));

  const degreeMap = new Map<string, number>();
  for (const edge of baseEdges) {
    degreeMap.set(edge.from_node_id, (degreeMap.get(edge.from_node_id) ?? 0) + 1);
    degreeMap.set(edge.to_node_id, (degreeMap.get(edge.to_node_id) ?? 0) + 1);
  }

  const MAX_SEGMENT_LEN = 12.0;
  const denseNodes: MapNode[] = [...baseNodes];
  const denseEdges: RoadEdge[] = [];
  const edgeIdMap = new Map<string, string[]>();

  for (const edge of baseEdges) {
    const a = nodeMap.get(edge.from_node_id);
    const b = nodeMap.get(edge.to_node_id);
    if (!a || !b) {
      denseEdges.push(edge);
      edgeIdMap.set(edge.id, [edge.id]);
      continue;
    }

    const dist = Math.hypot(b.x_percent - a.x_percent, b.y_percent - a.y_percent);
    const degA = degreeMap.get(edge.from_node_id) ?? 0;
    const degB = degreeMap.get(edge.to_node_id) ?? 0;
    // Direct single-segment corridor between two junctions/endpoints: enforce minimum 2 segments.
    // Corridors that already pass through a degree-2 midpoint keep their existing segmentation.
    const isUnsegmentedCorridor = degA !== 2 && degB !== 2 && dist >= 0.5;
    const minSteps = isUnsegmentedCorridor ? 2 : 1;
    const steps = Math.max(minSteps, Math.ceil(dist / MAX_SEGMENT_LEN));

    if (steps === 1) {
      denseEdges.push(edge);
      edgeIdMap.set(edge.id, [edge.id]);
      continue;
    }

    const chainNodeIds: string[] = [a.id];
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const ptId = `${edge.id}-pt-${i}`;
      const ptNode: MapNode = {
        id: ptId,
        layout_id: layoutId,
        x_percent: Math.round((a.x_percent + t * (b.x_percent - a.x_percent)) * 100) / 100,
        y_percent: Math.round((a.y_percent + t * (b.y_percent - a.y_percent)) * 100) / 100,
        label: `${edge.road_name} Pt ${i}`,
        node_type: "intersection",
      };
      denseNodes.push(ptNode);
      chainNodeIds.push(ptId);
    }
    chainNodeIds.push(b.id);

    const midIndex = Math.floor(steps / 2);
    const subEdgeIds: string[] = [];

    for (let i = 0; i < steps; i++) {
      const subId = `${edge.id}-s${i + 1}`;
      subEdgeIds.push(subId);
      const isSpecialPortion = i === midIndex;
      const subStatus =
        edge.status === "open"
          ? "open"
          : isSpecialPortion
          ? edge.status
          : "open";
      const subReason = subStatus === "open" ? null : edge.reason;

      denseEdges.push({
        ...edge,
        id: subId,
        from_node_id: chainNodeIds[i],
        to_node_id: chainNodeIds[i + 1],
        road_name: `${edge.road_name} (Sec ${i + 1}/${steps})`,
        status: subStatus,
        reason: subReason,
      });
    }

    edgeIdMap.set(edge.id, subEdgeIds);
  }

  return { nodes: denseNodes, edges: denseEdges, edgeIdMap };
}

const PDF_GRAPH = buildDenseLayoutGraph(DEMO_LAYOUT_ID_PDF);
const GRID_GRAPH = buildDenseLayoutGraph(DEMO_LAYOUT_ID_GRID);

function expandEdgeIds(edgeIds: string[], edgeIdMap: Map<string, string[]>): string[] {
  const expanded: string[] = [];
  for (const id of edgeIds) {
    const mapped = edgeIdMap.get(id);
    if (mapped) {
      expanded.push(...mapped);
    } else {
      expanded.push(id);
    }
  }
  return expanded;
}

function mapMiddleSubEdge(edgeId: string, edgeIdMap: Map<string, string[]>): string {
  const mapped = edgeIdMap.get(edgeId);
  if (!mapped || mapped.length === 0) return edgeId;
  return mapped[Math.floor(mapped.length / 2)];
}

function createRecommendedRoutesForLayout(
  layoutId: string,
  edgeIdMap: Map<string, string[]>
): RecommendedRoute[] {
  const prefix = layoutId.slice(0, 8);
  return [
    {
      id: `${prefix}-rec-1`,
      layout_id: layoutId,
      blocked_edge_id: mapMiddleSubEdge(`${prefix}-edge-west-gate-closed`, edgeIdMap),
      target_zone_node_id: `${prefix}-node-cooling`,
      edge_ids: expandEdgeIds(
        [
          `${prefix}-edge-clinic-exit`,
          `${prefix}-edge-office-spine`,
          `${prefix}-edge-spine-3`,
          `${prefix}-edge-ngate-cross`,
          `${prefix}-edge-p29-1`,
          `${prefix}-edge-p29-2`,
          `${prefix}-edge-p29-3`,
          `${prefix}-edge-p29-4`,
          `${prefix}-edge-p29-5`,
          `${prefix}-edge-p29-6`,
          `${prefix}-edge-p29-7`,
          `${prefix}-edge-p29-8`,
          `${prefix}-edge-ns83-4`,
        ],
        edgeIdMap
      ),
      title: "North Plant Bypass (Safety)",
      waypoints: null,
      note: "From Office Area Clinic, take Main Spine North -> North Plant Gate -> Power Block North Corridor -> Cooling Tower West Road (paved & wide for ambulance).",
      created_by_email: "safety.lead@nairayah1-site.com",
      updated_at: new Date(Date.now() - 15 * 60_000).toISOString(),
    },
  ];
}

function createBlockPinsForLayout(
  layoutId: string,
  edgeIdMap: Map<string, string[]>
): RoadBlockPin[] {
  const prefix = layoutId.slice(0, 8);
  const targetSubEdgeId = mapMiddleSubEdge(`${prefix}-edge-west-gate-closed`, edgeIdMap);
  return [
    {
      id: `${prefix}-pin-1`,
      layout_id: layoutId,
      x_percent: 57.5,
      y_percent: 43.4,
      nearest_edge_id: targetSubEdgeId,
      road_name: "Main Plant West Gate Road",
      severity: "closed",
      reason: "Mobile crane outriggers deployed — west gate road blocked",
      created_by_email: "safety.lead@nairayah1-site.com",
      created_at: new Date(Date.now() - 12 * 60_000).toISOString(),
    },
  ];
}

export const DEMO_NODES: MapNode[] = [
  ...PDF_GRAPH.nodes,
  ...GRID_GRAPH.nodes,
];

export const DEMO_EDGES: RoadEdge[] = [
  ...PDF_GRAPH.edges,
  ...GRID_GRAPH.edges,
];

export const DEMO_RECOMMENDED_ROUTES: RecommendedRoute[] = [
  ...createRecommendedRoutesForLayout(DEMO_LAYOUT_ID_PDF, PDF_GRAPH.edgeIdMap),
  ...createRecommendedRoutesForLayout(DEMO_LAYOUT_ID_GRID, GRID_GRAPH.edgeIdMap),
];

export const DEMO_BLOCK_PINS: RoadBlockPin[] = [
  ...createBlockPinsForLayout(DEMO_LAYOUT_ID_PDF, PDF_GRAPH.edgeIdMap),
  ...createBlockPinsForLayout(DEMO_LAYOUT_ID_GRID, GRID_GRAPH.edgeIdMap),
];

export const DEMO_EMERGENCY_ALERTS: EmergencyAlert[] = [];
