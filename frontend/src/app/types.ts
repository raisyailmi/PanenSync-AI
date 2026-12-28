export interface InventoryItem {
  id: number;
  commodity_name: string;
  stock_kg: number;
  cost_price_per_kg: number;
  current_price_per_kg: number;
  shelf_life_days: number;
  freshness_score?: number;
}

export interface AgentLog {
  agent_name: string;
  step_title: string;
  reasoning: string;
}

export interface Offer {
  buyer_name: string;
  proposed_price_per_kg: number;
  bundle_quantity_kg: number;
  total_revenue: number;
  draft_message: string;
  approval_status: string;
}

export interface PricePoint {
  date: string;
  price: number;
}

export interface VisionReport {
  commodity_name: string;
  estimated_shelf_life_days: number;
  freshness_percent: number;
  condition_summary: string;
  preview_url: string;
}

export const DEFAULT_HISTORY: Record<string, PricePoint[]> = {
  "Cabe Rawit Merah": [
    { date: "2026-12-21", price: 64262 },
    { date: "2026-12-22", price: 63851 },
    { date: "2026-12-23", price: 61993 },
    { date: "2026-12-24", price: 60924 },
    { date: "2026-12-25", price: 60904 },
    { date: "2026-12-26", price: 60691 },
    { date: "2026-12-27", price: 61648 },
  ],
  "Cabe Merah Besar": [
    { date: "2026-12-21", price: 61039 },
    { date: "2026-12-22", price: 62491 },
    { date: "2026-12-23", price: 63098 },
    { date: "2026-12-24", price: 63413 },
    { date: "2026-12-25", price: 63033 },
    { date: "2026-12-26", price: 62169 },
    { date: "2026-12-27", price: 61953 },
  ],
  Buncis: [
    { date: "2026-12-21", price: 14930 },
    { date: "2026-12-22", price: 14513 },
    { date: "2026-12-23", price: 14426 },
    { date: "2026-12-24", price: 13975 },
    { date: "2026-12-25", price: 13891 },
    { date: "2026-12-26", price: 13710 },
    { date: "2026-12-27", price: 13631 },
  ],
  Tomat: [
    { date: "2026-12-21", price: 13993 },
    { date: "2026-12-22", price: 14871 },
    { date: "2026-12-23", price: 15468 },
    { date: "2026-12-24", price: 16232 },
    { date: "2026-12-25", price: 16672 },
    { date: "2026-12-26", price: 17007 },
    { date: "2026-12-27", price: 17244 },
  ],
  "Bawang Merah": [
    { date: "2026-12-21", price: 31150 },
    { date: "2026-12-22", price: 31282 },
    { date: "2026-12-23", price: 31233 },
    { date: "2026-12-24", price: 31413 },
    { date: "2026-12-25", price: 31387 },
    { date: "2026-12-26", price: 31413 },
    { date: "2026-12-27", price: 31489 },
  ],
  "Bawang Putih": [
    { date: "2026-12-21", price: 27887 },
    { date: "2026-12-22", price: 27917 },
    { date: "2026-12-23", price: 27950 },
    { date: "2026-12-24", price: 27944 },
    { date: "2026-12-25", price: 27970 },
    { date: "2026-12-26", price: 27949 },
    { date: "2026-12-27", price: 27927 },
  ],
  Kentang: [
    { date: "2026-12-21", price: 16873 },
    { date: "2026-12-22", price: 16959 },
    { date: "2026-12-23", price: 16989 },
    { date: "2026-12-24", price: 17004 },
    { date: "2026-12-25", price: 17031 },
    { date: "2026-12-26", price: 17043 },
    { date: "2026-12-27", price: 16982 },
  ],
  "Telur Ayam Ras": [
    { date: "2026-12-21", price: 26751 },
    { date: "2026-12-22", price: 26714 },
    { date: "2026-12-23", price: 26641 },
    { date: "2026-12-24", price: 26595 },
    { date: "2026-12-25", price: 26551 },
    { date: "2026-12-26", price: 26492 },
    { date: "2026-12-27", price: 26477 },
  ],
};

export const FALLBACK_INVENTORY: InventoryItem[] = [
  {
    id: 1,
    commodity_name: "Cabe Rawit Merah",
    stock_kg: 40,
    cost_price_per_kg: 45000,
    current_price_per_kg: 61600,
    shelf_life_days: 2,
    freshness_score: 0.75,
  },
  {
    id: 2,
    commodity_name: "Cabe Merah Besar",
    stock_kg: 55,
    cost_price_per_kg: 46000,
    current_price_per_kg: 62000,
    shelf_life_days: 2,
    freshness_score: 0.78,
  },
  {
    id: 3,
    commodity_name: "Buncis",
    stock_kg: 35,
    cost_price_per_kg: 9500,
    current_price_per_kg: 13600,
    shelf_life_days: 3,
    freshness_score: 0.8,
  },
  {
    id: 4,
    commodity_name: "Tomat",
    stock_kg: 60,
    cost_price_per_kg: 11500,
    current_price_per_kg: 17200,
    shelf_life_days: 3,
    freshness_score: 0.82,
  },
  {
    id: 5,
    commodity_name: "Bawang Merah",
    stock_kg: 100,
    cost_price_per_kg: 23000,
    current_price_per_kg: 31500,
    shelf_life_days: 14,
    freshness_score: 0.95,
  },
];
