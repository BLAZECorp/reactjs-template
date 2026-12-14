import type {
  BlockTuple,
  BomSummary,
  BuilderPricingConfig,
  LabelData,
} from '../types/builder.types';

export const DEFAULT_PH_PRICING: BuilderPricingConfig = {
  currency: 'PHP',
  unitPrices: {
    cementBag40kg: 250,
    chbPiece: 18,
    sandCuM: 1200,
    gravelCuM: 1400,
    rebarKg: 55,
    lumberBdFt: 65,
    brickPiece: 14,
    steelMeter: 820,
    glassSqm: 1850,
    giRoofSqm: 420,
    paintSqm: 180,
    sodSqm: 220,
  },
  dailyWagesPhp: {
    mason: 850,
    carpenter: 850,
    welderRoofer: 950,
    painter: 750,
    helper: 600,
  },
};

const SHAPE_FACTOR = [1.0, 0.6, 0.75, 0.5, 0.85, 0.9] as const;

export function computeClientBomAndCost(
  blocks: BlockTuple[],
  pricing: BuilderPricingConfig = DEFAULT_PH_PRICING
): BomSummary {
  const footprintSet = new Set<string>();
  let cementBags = 0;
  let chbPcs = 0;
  let sandCuM = 0;
  let gravelCuM = 0;
  let rebarKg = 0;
  let lumberBdFt = 0;
  let brickPcs = 0;
  let steelMeters = 0;
  let glassSqm = 0;
  let roofSqm = 0;
  let paintSqm = 0;
  let sodSqm = 0;

  let masonDays = 0;
  let carpenterDays = 0;
  let welderDays = 0;
  let painterDays = 0;
  let helperDays = 0;

  for (const b of blocks) {
    const [x, , z, matId, , shapeId] = b;
    footprintSet.add(`${x},${z}`);
    const f = SHAPE_FACTOR[shapeId] ?? 1.0;

    switch (matId) {
      case 0:
        chbPcs += 12.5 * f;
        cementBags += 0.55 * f;
        sandCuM += 0.06 * f;
        rebarKg += 3 * f;
        masonDays += 0.22 * f;
        break;
      case 1:
        cementBags += 0.9 * f;
        sandCuM += 0.05 * f;
        gravelCuM += 0.1 * f;
        rebarKg += 3.3 * f;
        masonDays += 0.2 * f;
        break;
      case 2:
        lumberBdFt += 7 * f;
        carpenterDays += 0.18 * f;
        break;
      case 3:
        brickPcs += 50 * f;
        cementBags += 0.45 * f;
        sandCuM += 0.05 * f;
        masonDays += 0.25 * f;
        break;
      case 4:
        steelMeters += 1.0 * f;
        welderDays += 0.17 * f;
        break;
      case 5:
        glassSqm += 1.0 * f;
        carpenterDays += 0.16 * f;
        break;
      case 6:
        roofSqm += 1.0 * f;
        steelMeters += 0.25 * f;
        welderDays += 0.14 * f;
        break;
      case 7:
        sodSqm += 1.0 * f;
        helperDays += 0.08 * f;
        break;
      case 8:
        chbPcs += 12.5 * f;
        cementBags += 0.55 * f;
        sandCuM += 0.06 * f;
        paintSqm += 1.0 * f;
        masonDays += 0.18 * f;
        painterDays += 0.12 * f;
        break;
    }
  }

  const u = pricing.unitPrices;
  const w = pricing.dailyWagesPhp;

  const roundedCement = Math.ceil(cementBags);
  const roundedChb = Math.ceil(chbPcs);
  const roundedSand = Number(sandCuM.toFixed(2));
  const roundedGravel = Number(gravelCuM.toFixed(2));
  const roundedLumber = Math.ceil(lumberBdFt);
  const roundedBrick = Math.ceil(brickPcs);
  const roundedSteel = Number(steelMeters.toFixed(1));
  const roundedGlass = Number(glassSqm.toFixed(1));
  const roundedRoof = Number(roofSqm.toFixed(1));

  const materialPhp = Math.round(
    roundedCement * u.cementBag40kg +
      roundedChb * u.chbPiece +
      roundedSand * u.sandCuM +
      roundedGravel * u.gravelCuM +
      rebarKg * u.rebarKg +
      roundedLumber * u.lumberBdFt +
      roundedBrick * u.brickPiece +
      roundedSteel * u.steelMeter +
      roundedGlass * u.glassSqm +
      roundedRoof * u.giRoofSqm +
      paintSqm * u.paintSqm +
      sodSqm * u.sodSqm
  );

  const skilledSum = masonDays + carpenterDays + welderDays + painterDays;
  const totalHelperDays = helperDays + skilledSum * 0.5;

  const tradesNeeded = [
    { trade: 'Mason', manDays: Number(masonDays.toFixed(1)), dailyRatePhp: w.mason },
    { trade: 'Carpenter', manDays: Number(carpenterDays.toFixed(1)), dailyRatePhp: w.carpenter },
    {
      trade: 'Welder / Roofer',
      manDays: Number(welderDays.toFixed(1)),
      dailyRatePhp: w.welderRoofer,
    },
    { trade: 'Painter', manDays: Number(painterDays.toFixed(1)), dailyRatePhp: w.painter },
    {
      trade: 'Construction Helper',
      manDays: Number(totalHelperDays.toFixed(1)),
      dailyRatePhp: w.helper,
    },
  ]
    .filter((t) => t.manDays > 0)
    .map((t) => ({
      ...t,
      subtotalPhp: Math.round(t.manDays * t.dailyRatePhp),
    }));

  const laborPhp = tradesNeeded.reduce((acc, t) => acc + t.subtotalPhp, 0);
  const estimatedDays = Math.max(1, Math.ceil(Math.max(masonDays, carpenterDays, welderDays, 1)));

  return {
    blockCount: blocks.length,
    footprintSqm: footprintSet.size,
    cementBags: roundedCement,
    chbPcs: roundedChb,
    sandCuM: roundedSand,
    gravelCuM: roundedGravel,
    lumberBdFt: roundedLumber,
    brickPcs: roundedBrick,
    steelMeters: roundedSteel,
    glassSqm: roundedGlass,
    roofSqm: roundedRoof,
    estimatedMaterialPhp: materialPhp,
    estimatedLaborPhp: laborPhp,
    estimatedTotalPhp: materialPhp + laborPhp,
    estimatedDays,
    tradesNeeded,
  };
}

export interface StrategyPhase {
  id: number;
  title: string;
  done: boolean;
  hint: string;
}

export function computeStrategyPhases(blocks: BlockTuple[], labels: LabelData[]): StrategyPhase[] {
  let hasFoundation = false;
  let hasFraming = false;
  let hasWalls = false;
  let hasRoof = false;
  let hasFinish = false;

  for (const [, y, , matId, , shapeId] of blocks) {
    if (y === 0 && (matId === 1 || matId === 0)) hasFoundation = true;
    if (y >= 1 && (matId === 4 || shapeId === 3)) hasFraming = true;
    if (y >= 1 && (matId === 0 || matId === 2 || matId === 3 || matId === 8)) hasWalls = true;
    if (y >= 2 && (matId === 6 || shapeId === 4)) hasRoof = true;
    if (matId === 5 || matId === 8) hasFinish = true;
  }

  return [
    {
      id: 1,
      title: 'Foundation',
      done: hasFoundation,
      hint: 'Place Concrete blocks at ground level (Y=0)',
    },
    {
      id: 2,
      title: 'Framing',
      done: hasFraming || hasWalls,
      hint: 'Add Steel pillars or Timber columns',
    },
    {
      id: 3,
      title: 'Walls',
      done: hasWalls,
      hint: 'Build CHB, Brick, or Wood walls (Y>=1)',
    },
    {
      id: 4,
      title: 'Roofing',
      done: hasRoof,
      hint: 'Cover structure with GI Roof or Slopes',
    },
    {
      id: 5,
      title: 'Finishes & Labels',
      done: hasFinish && labels.length > 0,
      hint: 'Add Glass/Paint + a 3D Text Sign',
    },
  ];
}
