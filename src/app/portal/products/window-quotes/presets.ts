/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
// Ready-made layouts (the "design library"): sales staff pick one, then edit sizes / openings.
import { Design, OpeningType, Panel, ProductType } from './models';

const P = (opening: OpeningType, fill: 'GLASS' | 'SOLID' = 'GLASS'): Panel => ({ opening, fill });

export interface Preset {
  id: string; name: string; productType: ProductType; material: string; series: string;
  width: number; height: number; columns: number[]; rows: number[]; panels: Panel[];
}

export const PRESETS: Preset[] = [
  { id: 'slider2', name: '2-Track Sliding Window', productType: 'WINDOW', material: 'UPVC', series: 'UPVC-S88',
    width: 1800, height: 1200, columns: [900, 900], rows: [1200], panels: [P('SLIDING_R'), P('SLIDING_L')] },
  { id: 'slider3', name: '3-Panel Sliding Window', productType: 'WINDOW', material: 'ALUMINIUM', series: 'ALU-S92',
    width: 2400, height: 1350, columns: [800, 800, 800], rows: [1350], panels: [P('SLIDING_R'), P('FIXED'), P('SLIDING_L')] },
  { id: 'cas3', name: 'Casement – Fixed – Casement', productType: 'WINDOW', material: 'UPVC', series: 'UPVC-C60',
    width: 1800, height: 1500, columns: [600, 600, 600], rows: [1500], panels: [P('CASEMENT_L'), P('FIXED'), P('CASEMENT_R')] },
  { id: 'cas-vent', name: 'Casement Pair + Top Vent', productType: 'WINDOW', material: 'UPVC', series: 'UPVC-C60',
    width: 1500, height: 1800, columns: [750, 750], rows: [450, 1350],
    panels: [P('TOP_HUNG'), P('FIXED'), P('CASEMENT_L'), P('CASEMENT_R')] },
  { id: 'tt1', name: 'Tilt & Turn Single', productType: 'WINDOW', material: 'UPVC', series: 'UPVC-C60',
    width: 800, height: 1400, columns: [800], rows: [1400], panels: [P('TILT_TURN_L')] },
  { id: 'vent', name: 'Bathroom Ventilator', productType: 'WINDOW', material: 'ALUMINIUM', series: 'ALU-C50',
    width: 600, height: 450, columns: [600], rows: [450], panels: [P('TOP_HUNG')] },
  { id: 'door1', name: 'Single Door – Solid', productType: 'DOOR', material: 'WPC', series: 'WPC-F100',
    width: 900, height: 2100, columns: [900], rows: [2100], panels: [P('DOOR_L', 'SOLID')] },
  { id: 'door-fan', name: 'Single Door + Glass Fanlight', productType: 'DOOR', material: 'WOOD', series: 'WOOD-T125',
    width: 1000, height: 2400, columns: [1000], rows: [300, 2100], panels: [P('FIXED'), P('DOOR_R', 'SOLID')] },
  { id: 'french', name: 'French Door (Double)', productType: 'DOOR', material: 'UPVC', series: 'UPVC-D70',
    width: 1600, height: 2200, columns: [800, 800], rows: [2200], panels: [P('DOOR_L'), P('DOOR_R')] },
  { id: 'slide-door', name: 'Sliding Patio Door', productType: 'DOOR', material: 'ALUMINIUM', series: 'ALU-S92',
    width: 2400, height: 2200, columns: [1200, 1200], rows: [2200], panels: [P('SLIDING_R'), P('SLIDING_L')] },
  { id: 'steel-door', name: 'Steel Safety Door', productType: 'DOOR', material: 'STEEL', series: 'STL-D100',
    width: 1000, height: 2100, columns: [1000], rows: [2100], panels: [P('DOOR_L', 'SOLID')] },
  { id: 'frame', name: 'Door Frame Only (Chowkhat)', productType: 'FRAME', material: 'WPC', series: 'WPC-F100',
    width: 1000, height: 2100, columns: [1000], rows: [2100], panels: [] },
];

export function designFromPreset(p: Preset, defaults: { color: string; glass: string }, n = 1): Design {
  return {
    label: `${p.productType === 'WINDOW' ? 'W' : 'D'}${n}`,
    productType: p.productType, material: p.material, series: p.series,
    color: defaults.color, glass: defaults.glass,
    width: p.width, height: p.height,
    columns: [...p.columns], rows: [...p.rows], panels: p.panels.map(x => ({ ...x })),
    mesh: false, installation: true, quantity: 1,
  };
}

/** Split evenly; the last division absorbs rounding. */
export function evenSplit(total: number, n: number): number[] {
  const each = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? total - each * (n - 1) : each));
}
