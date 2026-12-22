/**
 * Maps concise on-map short labels to their complete, easy-to-understand full names.
 * Displayed on mouse hover over any map location and used by the pop-up search box
 * so staff can search by either short form (GT, HRSG, CCR, WTP, GIS) or full name.
 */
export const FULL_LOCATION_NAMES: Record<string, string> = {
  // Clinic & Offices
  "Site Clinic (Main Office)":
    "Site Medical Clinic — Main Project Office Area (Fixed Ambulance Origin)",
  "Main Office Area": "Main Project Management & Engineering Office Compound",
  "Admin & Mess Hall": "Main Administration Building & Staff Mess Hall",

  // Camps & Gates
  "North Camp & Gate (TCS1-1)":
    "North Living Accommodation Camp & Main Access Gate (TCS1-1)",
  "North Camp (West)": "North Labor Accommodation Camp — West Block",
  "North Camp (East)": "North Labor Accommodation Camp — East Block",
  "Subcontractor Camp": "Subcontractor Labor Accommodation Camp",
  "North Security Gate (IPP1-2)": "North Main Perimeter Security Gate (IPP1-2)",
  "West Security Gate": "West Perimeter Security Gate",
  "HWY 6465 Main Gate": "Highway 6465 Main Project Entrance Gate",
  "HWY 6465 Checkpoint (TCS1-3)":
    "Highway 6465 Security Access Checkpoint (TCS1-3)",
  "South Plant Gate (IPP1-3)": "South Power Plant Main Access Gate (IPP1-3)",
  "South Gate (IP-4)": "South Perimeter Access Checkpoint & Gate (IP-4)",
  "NE Corner (IPP1-1)": "Northeast Plant Perimeter Corner (IPP1-1)",
  "SE Corner (IPP1-4)": "Southeast Plant Perimeter Corner (IPP1-4)",

  // Power Block, Turbines & HRSG
  "Power Block (Pkg A/B)": "Main Power Block — Package A & Package B",
  "GT / STG Island (IPP1-1)":
    "Gas Turbine & Steam Turbine Power Island (GT/STG — IPP1-1)",
  "GT / STG Unit 1": "Gas Turbine & Steam Turbine Generator Unit 1 (GT/STG-1)",
  "GT / STG Unit 2": "Gas Turbine & Steam Turbine Generator Unit 2 (GT/STG-2)",
  "HRSG / Boiler Area":
    "Heat Recovery Steam Generator & Boiler Island (HRSG)",
  "STG Aux Building": "Steam Turbine Generator & Auxiliary Building Bay (STG)",

  // Plant Buildings, Electrical & Water
  "CCR (Control Room)": "Central Control Room & Auxiliary Building (CCR)",
  "GIS Building (Elec)":
    "Central Electrical & Gas-Insulated Switchgear Building (GIS)",
  "380kV GIS Switchyard":
    "380kV Gas-Insulated Switchyard & Main Substation Compound (GIS)",
  "Substation South Gate": "Substation & 380kV Switchyard South Access Gate",
  "East Switchgear (SWG)": "East Auxiliary & Electrical Switchgear Building (SWG)",
  "Cooling Tower (CW)":
    "Main Cooling Tower & Circulating Water Pump Area (CW)",
  "WTP (Water Plant)": "Water Treatment Plant & Clarifier Basins (WTP)",
  "Fuel Tank Farm & WTP Gate":
    "Fuel Oil Storage Tank Farm & Water Plant South Gate (WTP)",
  "Water Pump & Tanks": "Central Water Pump Station & Storage Tank Yard",
  "West Evap Pond": "West Evaporation & Settling Pond",
  "East Evap Pond": "East Evaporation & Settling Pond",
  "Plant NW Aux / Admin": "Plant Northwest Auxiliary & Administration Building",
  "Plant Warehouse": "Central Plant Warehouse & Auxiliary Compound",

  // Storage Yards & Laydown Bays
  "Doosan Storage Yard": "Doosan Main Equipment Storage Area (63,859 m²)",
  "Doosan Gate": "Doosan Storage Area North Entrance Gate",
  "SPECO III Storage Yard": "SPECO III Main Equipment Storage Area (92,652 m²)",
  "SPECO III Gate": "SPECO III Storage Area North Entrance Gate",
  "Batching Plant": "Concrete Batching Plant & Aggregate Compound",
  "Temp Workshop Yard": "Temporary Maintenance & Fabrication Workshop Yard",
  "West Reserved Area": "West Reserved Construction Expansion Area",
  "HRSG Storage":
    "Heat Recovery Steam Generator Equipment Storage Bay (HRSG)",
  "ACC Storage": "Air-Cooled Condenser Equipment Storage Bay (ACC)",
  "GTG / STG Storage":
    "Gas & Steam Turbine Generator Equipment Storage Bay (GTG/STG)",
  "General Storage": "General Construction Materials & Other Storage Bay",
  "BOP Storage": "Balance of Plant Equipment Storage Bay (BOP)",
  "Steel Storage": "Steel Structure Fabrication & Storage Bay",

  // Subcontractor & Civil Yards
  "IPP1-2 West Laydown": "IPP1-2 West Construction Laydown Area",
  "IPP1-2 Concrete Yard": "IPP1-2 North Concrete & Heavy Laydown Yard",
  "IPP1-2 Precast Yard": "IPP1-2 Precast Concrete Fabrication Yard",
  "West Site Parking": "West Temporary Site Facilities & Vehicle Parking",
  "CV Lab (Civil Lab)": "Civil Materials & Concrete Testing Laboratory (CV Lab)",
  "Civil Pkg-A Yard": "Civil Construction Package A Compound",
  "Civil Pkg-B Yard": "Civil Construction Package B Compound",
  "EL&I&C-A Yard": "Electrical, Instrumentation & Control Yard A (EL&I&C-A)",
  "EL&I&C-B Yard": "Electrical, Instrumentation & Control Yard B (EL&I&C-B)",
  "MECH-A Yard": "Mechanical Subcontractor Laydown Yard A (MECH-A)",
  "MECH-B Yard": "Mechanical Subcontractor Laydown Yard B (MECH-B)",
  "MECH-C Yard": "Mechanical Subcontractor Laydown Yard C (MECH-C)",
  "MECH-D Yard": "Mechanical Subcontractor Laydown Yard D (MECH-D)",
  "MECH-E Yard": "Mechanical Subcontractor Laydown Yard E (MECH-E)",
  "MECH-F Yard": "Mechanical Subcontractor Laydown Yard F (MECH-F)",

  // Road Junctions
  "North Plant Gate Jct": "North Plant Gate Main Spine Road Junction",
  "Office & Clinic Exit Jct": "Main Office & Site Clinic Exit Road Junction",
  "Main Spine Center Jct": "Main North-South Spine Central Crossing Junction",
  "Storage Access Jct": "Doosan / SPECO III Storage Yard Access Road Junction",
  "South Plant Spine Jct": "South Plant Gate Main Spine Road Junction",
  "HWY 6465 Spine Jct": "Highway 6465 & Main Spine Road Corner Junction",
  "West Camp Access Jct": "West Camp & Storage Yard Access Road Junction",
  "Batching HWY 6465 Jct": "Batching Plant & Highway 6465 Road Junction",
  "East Road North Jct": "East Perimeter Road North Corner Junction",
  "Plant West Gate Jct": "Main Plant West Gate Entrance Junction",
  "Central Plant Jct": "Central Plant Main Avenue Crossing Junction",
  "East Road Mid Jct": "East Perimeter Road Midpoint Junction",
  "East Road South Jct": "East Perimeter Road South Corner Junction",
};

/**
 * Returns the full human-readable name for any map node label.
 * Prefers an Admin-edited custom full_name when present.
 */
export function getFullLocationName(
  label: string,
  customFullName?: string | null
): string {
  const custom = customFullName?.trim();
  if (custom) return custom;
  return FULL_LOCATION_NAMES[label] ?? label;
}

/**
 * Returns combined lowercase text (short label + full name) for autocomplete search.
 */
export function getSearchableLocationText(
  label: string,
  customFullName?: string | null
): string {
  const full = getFullLocationName(label, customFullName);
  return full !== label ? `${label} ${full}`.toLowerCase() : label.toLowerCase();
}
