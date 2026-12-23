import type { UiLang } from "@/lib/i18n";

/**
 * Maps concise on-map short labels to their complete, easy-to-understand full names.
 * Displayed on mouse hover over any map location and used by the pop-up search box
 * so staff can search by either short form (GT, HRSG, CCR, WTP, GIS), full English name,
 * or Simplified Chinese name.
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
 * Simplified Chinese short labels for all site locations, gates, yards, and junctions.
 */
export const ZH_LOCATION_NAMES: Record<string, string> = {
  // Clinic & Offices
  "Site Clinic (Main Office)": "厂区医务室（主办公区）",
  "Main Office Area": "主办公区",
  "Admin & Mess Hall": "行政楼与员工食堂",

  // Camps & Gates
  "North Camp & Gate (TCS1-1)": "北区生活营地与大门 (TCS1-1)",
  "North Camp (West)": "北区营地（西区）",
  "North Camp (East)": "北区营地（东区）",
  "Subcontractor Camp": "分包商生活营地",
  "North Security Gate (IPP1-2)": "北门安保岗亭 (IPP1-2)",
  "West Security Gate": "西门安保岗亭",
  "HWY 6465 Main Gate": "6465 公路主大门",
  "HWY 6465 Checkpoint (TCS1-3)": "6465 公路检查站 (TCS1-3)",
  "South Plant Gate (IPP1-3)": "厂区南大门 (IPP1-3)",
  "South Gate (IP-4)": "南门安保岗 (IP-4)",
  "NE Corner (IPP1-1)": "东北角围墙 (IPP1-1)",
  "SE Corner (IPP1-4)": "东南角围墙 (IPP1-4)",

  // Power Block, Turbines & HRSG
  "Power Block (Pkg A/B)": "主厂房动力区 (A/B 标)",
  "GT / STG Island (IPP1-1)": "燃机 / 汽机岛 (IPP1-1)",
  "GT / STG Unit 1": "燃机 / 汽机 1 号机组",
  "GT / STG Unit 2": "燃机 / 汽机 2 号机组",
  "HRSG / Boiler Area": "余热锅炉区 (HRSG)",
  "STG Aux Building": "汽机辅机厂房 (STG)",

  // Plant Buildings, Electrical & Water
  "CCR (Control Room)": "中央控制室 (CCR)",
  "GIS Building (Elec)": "GIS 配电楼（电气）",
  "380kV GIS Switchyard": "380kV GIS 升压站",
  "Substation South Gate": "升压站南门",
  "East Switchgear (SWG)": "东侧配电室 (SWG)",
  "Cooling Tower (CW)": "冷却塔与循环水区 (CW)",
  "WTP (Water Plant)": "水处理车间 (WTP)",
  "Fuel Tank Farm & WTP Gate": "油罐区与水厂南门",
  "Water Pump & Tanks": "水泵房与储水罐区",
  "West Evap Pond": "西蒸发池",
  "East Evap Pond": "东蒸发池",
  "Plant NW Aux / Admin": "厂区西北辅机/行政楼",
  "Plant Warehouse": "厂区中心仓库",

  // Storage Yards & Laydown Bays
  "Doosan Storage Yard": "斗山设备堆场 (Doosan)",
  "Doosan Gate": "斗山堆场北门",
  "SPECO III Storage Yard": "山东电建三公司堆场 (SPECO III)",
  "SPECO III Gate": "电建三公司堆场北门",
  "Batching Plant": "混凝土搅拌站",
  "Temp Workshop Yard": "临时加工与维修车间",
  "West Reserved Area": "西侧预留施工区",
  "HRSG Storage": "余热锅炉设备堆场 (HRSG)",
  "ACC Storage": "空冷岛设备堆场 (ACC)",
  "GTG / STG Storage": "燃机/汽机设备堆场 (GTG/STG)",
  "General Storage": "综合材料堆场",
  "BOP Storage": "辅助系统设备堆场 (BOP)",
  "Steel Storage": "钢结构加工与堆场",

  // Subcontractor & Civil Yards
  "IPP1-2 West Laydown": "IPP1-2 西侧堆场",
  "IPP1-2 Concrete Yard": "IPP1-2 混凝土重件堆场",
  "IPP1-2 Precast Yard": "IPP1-2 预制构件场",
  "West Site Parking": "西侧临时设施与停车场",
  "CV Lab (Civil Lab)": "土建试验室 (CV Lab)",
  "Civil Pkg-A Yard": "土建 A 标施工堆场",
  "Civil Pkg-B Yard": "土建 B 标施工堆场",
  "EL&I&C-A Yard": "电仪 A 标堆场 (EL&I&C-A)",
  "EL&I&C-B Yard": "电仪 B 标堆场 (EL&I&C-B)",
  "MECH-A Yard": "机械安装 A 堆场 (MECH-A)",
  "MECH-B Yard": "机械安装 B 堆场 (MECH-B)",
  "MECH-C Yard": "机械安装 C 堆场 (MECH-C)",
  "MECH-D Yard": "机械安装 D 堆场 (MECH-D)",
  "MECH-E Yard": "机械安装 E 堆场 (MECH-E)",
  "MECH-F Yard": "机械安装 F 堆场 (MECH-F)",

  // Road Junctions
  "North Plant Gate Jct": "北门主干道交叉口",
  "Office & Clinic Exit Jct": "办公区与医务室出口交叉口",
  "Main Spine Center Jct": "南北主干道中心交叉口",
  "Storage Access Jct": "堆场入口交叉口",
  "South Plant Spine Jct": "南门主干道交叉口",
  "HWY 6465 Spine Jct": "6465 公路与主干道交叉口",
  "West Camp Access Jct": "西营地与堆场交叉口",
  "Batching HWY 6465 Jct": "搅拌站与 6465 公路交叉口",
  "East Road North Jct": "东环路北角交叉口",
  "Plant West Gate Jct": "主厂区西门入口交叉口",
  "Central Plant Jct": "主厂区中央大道交叉口",
  "East Road Mid Jct": "东环路中段交叉口",
  "East Road South Jct": "东环路南角交叉口",
};

/**
 * Simplified Chinese full hover descriptions for site locations.
 */
export const ZH_FULL_LOCATION_NAMES: Record<string, string> = {
  "Site Clinic (Main Office)": "厂区医务室 — 项目主办公区（固定救护车出发点）",
  "Main Office Area": "项目管理与工程主办公区",
  "Admin & Mess Hall": "项目主行政楼与员工食堂",
  "North Camp & Gate (TCS1-1)": "北区生活住宿营地与主入口大门 (TCS1-1)",
  "North Camp (West)": "北区劳务住宿营地 — 西区",
  "North Camp (East)": "北区劳务住宿营地 — 东区",
  "Subcontractor Camp": "分包商员工住宿营地",
  "North Security Gate (IPP1-2)": "北侧主围墙安保大门 (IPP1-2)",
  "West Security Gate": "西侧围墙安保大门",
  "HWY 6465 Main Gate": "6465 公路项目主入口大门",
  "HWY 6465 Checkpoint (TCS1-3)": "6465 公路安保检查站 (TCS1-3)",
  "South Plant Gate (IPP1-3)": "电厂南侧主入口大门 (IPP1-3)",
  "South Gate (IP-4)": "南侧围墙安保检查站与大门 (IP-4)",
  "NE Corner (IPP1-1)": "厂区东北角围墙 (IPP1-1)",
  "SE Corner (IPP1-4)": "厂区东南角围墙 (IPP1-4)",
  "Power Block (Pkg A/B)": "主厂房动力区 — A 标与 B 标",
  "GT / STG Island (IPP1-1)": "燃气轮机与蒸汽轮机主动力岛 (GT/STG — IPP1-1)",
  "GT / STG Unit 1": "1 号燃机与汽轮发电机组 (GT/STG-1)",
  "GT / STG Unit 2": "2 号燃机与汽轮发电机组 (GT/STG-2)",
  "HRSG / Boiler Area": "余热锅炉岛区域 (HRSG)",
  "STG Aux Building": "汽轮发电机及辅机厂房 (STG)",
  "CCR (Control Room)": "中央控制室与辅控楼 (CCR)",
  "GIS Building (Elec)": "中央电气与气体绝缘开关楼 (GIS)",
  "380kV GIS Switchyard": "380kV GIS 升压站与主变电站区域",
  "Substation South Gate": "380kV 升压站南入口大门",
  "East Switchgear (SWG)": "东侧辅机与电气配电楼 (SWG)",
  "Cooling Tower (CW)": "主冷却塔与循环水泵房区域 (CW)",
  "WTP (Water Plant)": "水处理车间与澄清池 (WTP)",
  "Fuel Tank Farm & WTP Gate": "燃油储罐区与水处理厂南门 (WTP)",
  "Water Pump & Tanks": "中心水泵房与储水罐区",
  "West Evap Pond": "西侧蒸发沉淀池",
  "East Evap Pond": "东侧蒸发沉淀池",
  "Plant NW Aux / Admin": "厂区西北辅机与行政办公楼",
  "Plant Warehouse": "厂区中心设备仓库与堆场",
  "Doosan Storage Yard": "斗山主设备堆场 (63,859 m²)",
  "Doosan Gate": "斗山堆场北侧入口大门",
  "SPECO III Storage Yard": "山东电建三公司主设备堆场 (92,652 m²)",
  "SPECO III Gate": "电建三公司堆场北侧入口大门",
  "Batching Plant": "混凝土搅拌站与骨料堆场",
  "Temp Workshop Yard": "临时检修与金属加工车间",
  "West Reserved Area": "西侧预留施工扩建区",
  "HRSG Storage": "余热锅炉设备专用堆场 (HRSG)",
  "ACC Storage": "空冷岛设备专用堆场 (ACC)",
  "GTG / STG Storage": "燃机与汽机设备专用堆场 (GTG/STG)",
  "General Storage": "通用施工材料与杂项堆场",
  "BOP Storage": "辅助系统设备堆场 (BOP)",
  "Steel Storage": "钢结构制作与存放堆场",
  "IPP1-2 West Laydown": "IPP1-2 西侧施工堆场",
  "IPP1-2 Concrete Yard": "IPP1-2 北侧混凝土与重件堆场",
  "IPP1-2 Precast Yard": "IPP1-2 预制混凝土构件场",
  "West Site Parking": "西侧临时设施与车辆停放区",
  "CV Lab (Civil Lab)": "土建材料与混凝土检测试验室",
  "Civil Pkg-A Yard": "土建施工 A 标营地与堆场",
  "Civil Pkg-B Yard": "土建施工 B 标营地与堆场",
  "EL&I&C-A Yard": "电气仪控施工 A 堆场 (EL&I&C-A)",
  "EL&I&C-B Yard": "电气仪控施工 B 堆场 (EL&I&C-B)",
  "MECH-A Yard": "机械安装分包商 A 堆场 (MECH-A)",
  "MECH-B Yard": "机械安装分包商 B 堆场 (MECH-B)",
  "MECH-C Yard": "机械安装分包商 C 堆场 (MECH-C)",
  "MECH-D Yard": "机械安装分包商 D 堆场 (MECH-D)",
  "MECH-E Yard": "机械安装分包商 E 堆场 (MECH-E)",
  "MECH-F Yard": "机械安装分包商 F 堆场 (MECH-F)",
};

/**
 * Exact Chinese translations for site road names.
 */
const ZH_ROAD_NAMES: Record<string, string> = {
  "Main Plant West Gate Road": "主厂区西门大道",
  "North Plant Gate Access": "北厂门连接道",
  "Plant North Perimeter (West)": "厂区北环路（西段）",
  "Plant North Perimeter (Mid)": "厂区北环路（中段）",
  "Plant North Perimeter (HRSG)": "厂区北环路（余热锅炉段）",
  "Plant North Perimeter (GT)": "厂区北环路（燃机段）",
  "NE Corner (IPP1-1) Link": "东北角连接道 (IPP1-1)",
  "Plant West Perimeter (North)": "厂区西环路（北段）",
  "Plant West Perimeter (Upper Mid)": "厂区西环路（中北段）",
  "Plant West Perimeter (Lower Mid)": "厂区西环路（中南段）",
  "Plant West Perimeter (South)": "厂区西环路（南段）",
  "Plant SW Corner Link": "厂区西南角连接道",
  "East Perimeter Road (Far North)": "东环路（最北段）",
  "East Perimeter Road (North)": "东环路（北段）",
  "East Perimeter Road (South)": "东环路（南段）",
  "SE Corner (IPP1-4) Link": "东南角连接道 (IPP1-4)",
  "Plant South Outer Perimeter": "厂区南外环路",
  "Power Block North Corridor (West)": "主厂房北通道（西段）",
  "Power Block North Corridor": "主厂房北通道",
  "Power Block North Corridor (Mid)": "主厂房北通道（中段）",
  "Power Block North Corridor (East)": "主厂房北通道（东段）",
  "HRSG South Corridor (West)": "余热锅炉南通道（西段）",
  "HRSG South Corridor (East)": "余热锅炉南通道（东段）",
  "GT/STG South Corridor (West)": "燃机/汽机南通道（西段）",
  "GT/STG South Corridor (Mid)": "燃机/汽机南通道（中段）",
  "GT/STG South Corridor (East)": "燃机/汽机南通道（东段）",
  "IPP1-1 East Road Link": "IPP1-1 东路连接段",
  "Central Plant Avenue (West)": "厂区中央大道（西段）",
  "Central Plant Avenue (West-Mid)": "厂区中央大道（中西段）",
  "Central Plant Avenue (Mid)": "厂区中央大道（中段）",
  "Central Plant Avenue (East)": "厂区中央大道（东段）",
  "East Mid Gate Link": "东中门连接道",
  "Mid-South Plant Avenue (West)": "厂区中南大道（西段）",
  "Mid-South Plant Avenue (WTP)": "厂区中南大道（水厂段）",
  "Mid-South Plant Avenue (CCR)": "厂区中南大道（中控段）",
  "Mid-South Plant Avenue (Pumps)": "厂区中南大道（水泵段）",
  "Mid-South Plant Avenue (Cooling)": "厂区中南大道（冷却塔段）",
  "Mid-South Plant Avenue (East)": "厂区中南大道（东段）",
  "Mid-South Plant Avenue (Switchyard)": "厂区中南大道（升压站段）",
  "South Plant Gate Entry": "南厂门入口道",
  "South Plant Road (West)": "厂区南路（西段）",
  "South Plant Road (Ponds)": "厂区南路（蒸发池段）",
  "South Plant Road (East Ponds)": "厂区南路（东蒸发池段）",
  "Substation South Approach": "升压站南入口道",
  "Substation East Link": "升压站东连接道",
  "South East Gate Link": "东南门连接道",
  "Plant Central Spine (North)": "厂区中央南北干道（北段）",
  "CCR West Spine": "中控室西侧干道",
  "CCR South Spine": "中控室南侧干道",
  "WTP East Spine": "水厂东侧干道",
  "Plant Warehouse Spine (North)": "厂区仓库干道（北段）",
  "Plant Warehouse Spine (South)": "厂区仓库干道（南段）",
  "GIS / Pump Spine": "GIS / 水泵房干道",
  "HRSG West Road (North)": "余热锅炉西路（北段）",
  "HRSG West Road (South)": "余热锅炉西路（南段）",
  "GT Island West Road (North)": "燃机岛西路（北段）",
  "GT Island West Road (Mid)": "燃机岛西路（中段）",
  "GT Island West Road (South)": "燃机岛西路（南段）",
  "Cooling Tower West Road": "冷却塔西路",
  "Cooling-to-Ponds Road": "冷却塔至蒸发池道路",
  "380kV Switchyard West Road": "380kV 升压站西路",
  "GT Island East Road (North)": "燃机岛东路（北段）",
  "GT Island East Road (Mid)": "燃机岛东路（中段）",
  "GT Island East Road (South)": "燃机岛东路（南段）",
  "East Plant Inner Road (North)": "厂区东内环路（北段）",
  "East Switchgear Inner Road": "东配电室内环路",
  "East Plant Inner Road (Mid)": "厂区东内环路（中段）",
  "380kV Switchyard East Road": "380kV 升压站东路",
  "Civil / EL&IC West Road": "土建 / 电仪西路",
  "Subcontractor Yards Road (West)": "分包商堆场道路（西段）",
  "Subcontractor Yards Road": "分包商堆场道路",
  "Subcontractor Yards Road (East)": "分包商堆场道路（东段）",
  "Civil Yards Center Road": "土建堆场中心路",
  "Civil Yards South Road": "土建堆场南路",
  "Steel Storage SE Link": "钢结构堆场东南连接道",
  "Storage South Exit Link": "堆场南出口连接道",
  "Main North-South Spine": "厂区南北主干道",
  "Main Spine (North)": "南北主干道（北段）",
  "Main Spine (Mid)": "南北主干道（中段）",
  "Main Spine (South)": "南北主干道（南段）",
  "Main Office & Clinic Exit": "主办公区与医务室出口道",
  "HWY 6465 Access Road": "6465 公路连接道",
};

const ZH_PRESETS: Record<string, string> = {
  // Emergency types
  "Medical Injury / Trauma": "医疗外伤 / 创伤",
  "Heat Exhaustion / Collapse": "中暑 / 晕厥",
  "Fall from Height": "高处坠落",
  "Electrical Shock / Burn": "触电 / 烧伤",
  "Fire / Rescue": "火灾 / 救援",
  "Vehicle / Crane Incident": "车辆 / 吊车事故",
  // Road closure reasons
  "Crane lifting operation": "吊车吊装作业",
  "Trench excavation": "沟槽开挖作业",
  "Concrete pouring": "混凝土浇筑",
  "Heavy haulage / rigging": "大件运输 / 起重",
  "Utility cable crossing": "管线 / 电缆穿越",
  "Active work permit / barricade": "作业许可 / 围蔽施工",
  "Heavy crane lifting & trench work — closed until 18:00":
    "重型吊车吊装与沟槽开挖 — 封闭至 18:00",
  "Single lane open — underground cable excavation on shoulder":
    "单车道通行 — 路肩地下电缆开挖",
  "Junction blocked — crane / excavation work":
    "交叉口封闭 — 吊装 / 开挖作业",
  "Blocked by Site Safety": "现场安全部已封路",
};

/**
 * Translates a site location / node label into Simplified Chinese when lang === "zh".
 */
export function translateLocationLabel(label: string, lang: UiLang): string {
  if (lang !== "zh" || !label) return label;
  if (ZH_LOCATION_NAMES[label]) return ZH_LOCATION_NAMES[label];

  // Handle auto-generated road point labels like "Main Spine Road Pt 2"
  const ptMatch = label.match(/^(.*)\s+Pt\s+(\d+)$/i);
  if (ptMatch) {
    return `${translateRoadName(ptMatch[1].trim(), lang)} 点位 ${ptMatch[2]}`;
  }
  return translateRoadName(label, lang);
}

/**
 * Translates a site road name (including dynamic section suffixes like "(Sec 1/3)") into Chinese.
 */
export function translateRoadName(roadName: string, lang: UiLang): string {
  if (lang !== "zh" || !roadName) return roadName;

  // Strip and preserve section suffix "(Sec 1/3)"
  const secMatch = roadName.match(/^(.*?)\s*\(Sec\s+(\d+)\/(\d+)\)$/i);
  const baseName = secMatch ? secMatch[1].trim() : roadName.trim();
  const secSuffix = secMatch ? ` (第 ${secMatch[2]}/${secMatch[3]} 段)` : "";

  if (ZH_ROAD_NAMES[baseName]) {
    return `${ZH_ROAD_NAMES[baseName]}${secSuffix}`;
  }
  if (ZH_LOCATION_NAMES[baseName]) {
    return `${ZH_LOCATION_NAMES[baseName]}${secSuffix}`;
  }

  // Fallback phrase-level translation for any custom/compound road names
  const translated = baseName
    .replace(/\bMain Spine\b/gi, "南北主干道")
    .replace(/\bNorth Camp\b/gi, "北区营地")
    .replace(/\bWest Camp\b/gi, "西营地")
    .replace(/\bSubcontractor Camp\b/gi, "分包商营地")
    .replace(/\bMain Office\b/gi, "主办公区")
    .replace(/\bSite Clinic\b/gi, "厂区医务室")
    .replace(/\bDoosan\b/gi, "斗山")
    .replace(/\bSPECO III\b/gi, "电建三公司")
    .replace(/\bBatching Plant\b/gi, "搅拌站")
    .replace(/\bStorage Yard\b/gi, "堆场")
    .replace(/\bStorage\b/gi, "堆场")
    .replace(/\bPerimeter Road\b/gi, "环厂路")
    .replace(/\bPerimeter\b/gi, "环路")
    .replace(/\bAccess Road\b/gi, "通道")
    .replace(/\bAccess\b/gi, "入口")
    .replace(/\bCorridor\b/gi, "通道")
    .replace(/\bAvenue\b/gi, "大道")
    .replace(/\bBypass\b/gi, "绕行道")
    .replace(/\bSpine\b/gi, "主干道")
    .replace(/\bLink\b/gi, "连接道")
    .replace(/\bRoad\b/gi, "道路")
    .replace(/\bGate\b/gi, "大门")
    .replace(/\bJct\b/gi, "交叉口")
    .replace(/\bNorth\b/gi, "北")
    .replace(/\bSouth\b/gi, "南")
    .replace(/\bEast\b/gi, "东")
    .replace(/\bWest\b/gi, "西")
    .replace(/\bCenter\b|\bCentral\b/gi, "中心")
    .replace(/\bMid\b/gi, "中段")
    .replace(/\bHWY\b/gi, "公路");

  return `${translated}${secSuffix}`;
}

/**
 * Translates preset emergency types, road closure reasons, and common status strings.
 */
export function translatePresetText(text: string, lang: UiLang): string {
  if (lang !== "zh" || !text) return text;
  return ZH_PRESETS[text] ?? text;
}

/**
 * Formats ETA labels like "~2 min" or "< 1 min" into Chinese when lang === "zh".
 */
export function translateEtaLabel(etaLabel: string, lang: UiLang): string {
  if (lang !== "zh" || !etaLabel) return etaLabel;
  return etaLabel
    .replace(/^<\s*1\s*min$/i, "小于 1 分钟")
    .replace(/^~\s*(\d+(?:\.\d+)?)\s*min$/i, "约 $1 分钟")
    .replace(/min/gi, "分钟");
}

/**
 * Translates role names ("admin" | "safety" | "medical") for display badges.
 */
export function translateRoleLabel(role: string, lang: UiLang): string {
  if (lang !== "zh") return role;
  const r = role.toLowerCase();
  if (r === "admin") return "管理员";
  if (r === "safety") return "现场安全";
  if (r === "medical") return "医疗团队";
  return role;
}

/**
 * Returns the full human-readable name for any map node label.
 * Prefers an Admin-edited custom full_name when present in English,
 * or localized Chinese full name when lang === "zh".
 */
export function getFullLocationName(
  label: string,
  customFullName?: string | null,
  lang: UiLang = "en"
): string {
  if (lang === "zh") {
    if (ZH_FULL_LOCATION_NAMES[label]) return ZH_FULL_LOCATION_NAMES[label];
    if (ZH_LOCATION_NAMES[label]) return ZH_LOCATION_NAMES[label];
    const custom = customFullName?.trim();
    if (custom) return custom;
    return translateLocationLabel(label, "zh");
  }
  const custom = customFullName?.trim();
  if (custom) return custom;
  return FULL_LOCATION_NAMES[label] ?? label;
}

/**
 * Returns combined lowercase text (English short + English full + Chinese short + Chinese full)
 * so autocomplete search works seamlessly in BOTH English and Chinese!
 */
export function getSearchableLocationText(
  label: string,
  customFullName?: string | null
): string {
  const fullEn = getFullLocationName(label, customFullName, "en");
  const shortZh = ZH_LOCATION_NAMES[label] ?? "";
  const fullZh = ZH_FULL_LOCATION_NAMES[label] ?? "";
  return `${label} ${fullEn} ${shortZh} ${fullZh}`.toLowerCase();
}
