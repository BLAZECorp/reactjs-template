export type BlockTuple = [number, number, number, number, number, number, number];
// [x, y, z, matId, colorIdx, shapeId, rot]

export interface LabelData {
  id: string;
  x: number;
  y: number;
  z: number;
  text: string;
}

export type BuilderMode = 'CREATIVE' | 'STRATEGY';
export type BuilderTool = 'place' | 'wall' | 'paint' | 'erase' | 'eyedropper' | 'sign';
export type QualityTier = 'low' | 'balanced' | 'ultra';

export interface MaterialSpec {
  id: number;
  key: string;
  name: string;
  shortName: string;
  defaultHex: string;
  roughness: number;
  metalness: number;
  transparent?: boolean;
  opacity?: number;
  unitSummary: string;
}

export const BUILDER_MATERIALS: MaterialSpec[] = [
  {
    id: 0,
    key: 'CHB',
    name: 'Hollow Block (CHB)',
    shortName: 'CHB',
    defaultHex: '#94a3b8',
    roughness: 0.92,
    metalness: 0.04,
    unitSummary: '12.5 pcs CHB + 0.55 bag cement',
  },
  {
    id: 1,
    key: 'CONCRETE',
    name: 'Poured Concrete',
    shortName: 'Concrete',
    defaultHex: '#cbd5e1',
    roughness: 0.88,
    metalness: 0.05,
    unitSummary: '0.90 bag cement + sand & gravel',
  },
  {
    id: 2,
    key: 'WOOD',
    name: 'Lumber / Wood',
    shortName: 'Wood',
    defaultHex: '#b47b48',
    roughness: 0.8,
    metalness: 0.02,
    unitSummary: '7 bd.ft good lumber + fasteners',
  },
  {
    id: 3,
    key: 'BRICK',
    name: 'Red Clay Brick',
    shortName: 'Brick',
    defaultHex: '#b44c3a',
    roughness: 0.88,
    metalness: 0.03,
    unitSummary: '50 pcs brick + 0.45 bag cement',
  },
  {
    id: 4,
    key: 'STEEL',
    name: 'Structural Steel',
    shortName: 'Steel',
    defaultHex: '#475569',
    roughness: 0.35,
    metalness: 0.82,
    unitSummary: '1m structural steel + welding',
  },
  {
    id: 5,
    key: 'GLASS',
    name: 'Tempered Glass',
    shortName: 'Glass',
    defaultHex: '#7dd3fc',
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.48,
    unitSummary: '1 sqm aluminum + 6mm glass',
  },
  {
    id: 6,
    key: 'ROOF',
    name: 'GI Roofing Sheet',
    shortName: 'Roof',
    defaultHex: '#0284c7',
    roughness: 0.42,
    metalness: 0.55,
    unitSummary: '1 sqm rib-type GI + purlins',
  },
  {
    id: 7,
    key: 'GRASS',
    name: 'Site Grass / Soil',
    shortName: 'Grass',
    defaultHex: '#4ade80',
    roughness: 0.95,
    metalness: 0.0,
    unitSummary: '1 sqm topsoil + sod',
  },
  {
    id: 8,
    key: 'PAINTED',
    name: 'Painted Finish',
    shortName: 'Color',
    defaultHex: '#f8fafc',
    roughness: 0.55,
    metalness: 0.05,
    unitSummary: 'CHB + skimcoat + 2-coat paint',
  },
];

export interface ShapeSpec {
  id: number;
  key: string;
  name: string;
}

export const BUILDER_SHAPES: ShapeSpec[] = [
  { id: 0, key: 'CUBE', name: 'Block' },
  { id: 1, key: 'SLAB', name: 'Slab' },
  { id: 2, key: 'WALL', name: 'Wall' },
  { id: 3, key: 'PILLAR', name: 'Pillar' },
  { id: 4, key: 'SLOPE', name: 'Roof Slope' },
  { id: 5, key: 'STAIRS', name: 'Stairs' },
];

export const BUILDER_COLORS = [
  '#ffffff', // 0: White / Natural
  '#cbd5e1', // 1: Light Slate
  '#64748b', // 2: Cool Gray
  '#1e293b', // 3: Charcoal
  '#ef4444', // 4: Brick Red
  '#f97316', // 5: Terracotta Orange
  '#facc15', // 6: Safety Yellow
  '#22c55e', // 7: Turf Green
  '#14b8a6', // 8: Teal
  '#0ea5e9', // 9: Sky Blue
  '#1d4ed8', // 10: Royal Blue
  '#6366f1', // 11: Indigo
  '#a855f7', // 12: Purple
  '#ec4899', // 13: Rose
  '#b47b48', // 14: Oak Wood
  '#78350f', // 15: Dark Walnut
];

export interface BuilderPricingConfig {
  currency: 'PHP';
  unitPrices: {
    cementBag40kg: number;
    chbPiece: number;
    sandCuM: number;
    gravelCuM: number;
    rebarKg: number;
    lumberBdFt: number;
    brickPiece: number;
    steelMeter: number;
    glassSqm: number;
    giRoofSqm: number;
    paintSqm: number;
    sodSqm: number;
  };
  dailyWagesPhp: {
    mason: number;
    carpenter: number;
    welderRoofer: number;
    painter: number;
    helper: number;
  };
}

export interface BomSummary {
  blockCount: number;
  footprintSqm: number;
  cementBags: number;
  chbPcs: number;
  sandCuM: number;
  gravelCuM: number;
  lumberBdFt: number;
  brickPcs: number;
  steelMeters: number;
  glassSqm: number;
  roofSqm: number;
  estimatedMaterialPhp: number;
  estimatedLaborPhp: number;
  estimatedTotalPhp: number;
  estimatedDays: number;
  tradesNeeded: { trade: string; manDays: number; dailyRatePhp: number; subtotalPhp: number }[];
}

export interface BuilderProject {
  id: string;
  title: string;
  templateId: string;
  mode: BuilderMode;
  targetBudgetPhp: number | null;
  gridSize: number;
  blocks?: BlockTuple[];
  labels?: LabelData[];
  blockCount: number;
  thumbnailUrl: string | null;
  estimatedMaterialPhp: number;
  estimatedLaborPhp: number;
  estimatedDays: number;
  bomSummary: BomSummary | null;
  createdAt: string;
  updatedAt: string;
}
