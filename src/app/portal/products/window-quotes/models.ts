/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
// Shared domain model — mirrors the Java records in the Spring Boot backend.

export type ProductType = 'WINDOW' | 'DOOR' | 'FRAME';
export type OpeningType =
  | 'FIXED'
  | 'CASEMENT_L' | 'CASEMENT_R'
  | 'TILT_TURN_L' | 'TILT_TURN_R'
  | 'TOP_HUNG'
  | 'SLIDING_L' | 'SLIDING_R'
  | 'DOOR_L' | 'DOOR_R';
export type Fill = 'GLASS' | 'SOLID';

/** track: the sliding channel the panel runs in, 1 = front (outside) … tracks = back (inside); used when Design.tracks is set. */
export interface Panel { opening: OpeningType; fill: Fill; track?: number; }

export interface Design {
  label: string;
  productType: ProductType;
  material: string;
  series: string;
  color: string;
  glass: string;
  width: number;          // mm
  height: number;         // mm
  columns: number[];      // widths, left → right (mm)
  rows: number[];         // heights, top → bottom (mm)
  panels: Panel[];        // row-major: row * columns.length + col
  mesh: boolean;
  installation: boolean;
  quantity: number;
  /**
   * Sliding channels in the frame (2, 3 or 4). Unset = automatic: sliding sashes alternate on two channels.
   * When set, a fixed panel in a row with sliding sashes is a fixed sash in its own channel too.
   */
  tracks?: number;
}

export interface ProfileSeries {
  code: string; name: string; kind: string;
  frameDepth: number; frameFace: number; sashFace: number; mullionFace: number;
  frameRatePerM: number; sashRatePerM: number; mullionRatePerM: number;
}
export interface MaterialDef {
  code: string; name: string;
  labourRatePerSqm: number; solidPanelRatePerSqm: number; reinforcementRatePerM: number;
  colors: string[]; series: ProfileSeries[];
}
export interface ColorDef { code: string; name: string; hex: string; surchargePct: number; }
export interface GlassDef { code: string; name: string; ratePerSqm: number; }
export interface HardwareDef { opening: OpeningType; name: string; price: number; }
export interface Settings {
  wastagePct: number; marginPct: number; taxPct: number;
  meshRatePerSqm: number; installationRatePerSqm: number; quoteValidityDays: number;
}
export interface Catalog {
  currency: string; settings: Settings;
  materials: MaterialDef[]; colors: ColorDef[]; glass: GlassDef[]; hardware: HardwareDef[];
}

export interface BomLine { category: string; description: string; qty: number; unit: string; rate: number; amount: number; }
export interface PriceBreakdown {
  lines: BomLine[]; areaSqm: number; materialCost: number; wastage: number; labour: number;
  installation: number; costPerUnit: number; marginAmount: number; unitPrice: number;
  quantity: number; lineTotal: number; warnings: string[];
}

export interface Customer { customerName: string; customerPhone: string; customerEmail: string; siteAddress: string; notes: string; }

export type QuoteFormat = 'TABLE' | 'DESIGN';
export type LineKind = 'DESIGN' | 'ITEM' | 'SECTION';
/** How a line is counted: square feet, numbers, running feet, a plain quantity, or a lump sum (the rate is the total). */
export type LineUnit = 'SQFT' | 'NOS' | 'RFT' | 'QTY' | 'LUMPSUM';
/** A design is priced by its costing breakdown, or by its area at a rate per sq ft. */
export type LinePricing = 'COSTING' | 'SQFT';
export type DiscountType = 'PCT' | 'AMT';
/** ADD: GST on top of the total; INCL: the rates include all taxes. */
export type GstMode = 'ADD' | 'INCL';

/** One line of a quotation, in its order (mirrors QuoteLine.java). */
export interface QuoteLine {
  kind: LineKind;
  /** ITEM: the item name; SECTION: the heading. */
  title?: string | null;
  /** ITEM: one point per line; DESIGN: profile details, one per line. */
  description?: string | null;
  size?: string | null;
  nos?: number | null;
  unit?: LineUnit | null;
  /** null = lump sum. */
  qty?: number | null;
  rate?: number | null;
  design?: Design | null;
  pricing?: LinePricing | null;
  ratePerSqft?: number | null;
  /** The costing as edited by hand; null = as calculated. */
  costLines?: BomLine[] | null;
  /** This line's margin; null = the catalogue's. */
  marginPct?: number | null;
  code?: string | null;
  location?: string | null;
  accessories?: string | null;
  remarks?: string | null;
}

export interface LineResult {
  unit: LineUnit; qty: number | null; rate: number; unitPrice: number; total: number; areaSqft: number | null; price: PriceBreakdown | null;
}
export interface PricedLine { line: QuoteLine; result: LineResult | null; }

/** The printed texts and settings of a quotation. */
export interface QuoteOptions {
  roundLines: boolean; gstSplit: boolean; coverLetter: boolean;
  letter: string; termsTable: string; termsDesign: string; prerequisites: string;
  project: string; place: string; website: string;
  bankAccountName: string; bankAccountNo: string; bankName: string; bankBranch: string; bankIfsc: string;
}

export interface QuoteTotals {
  subtotal: number; transport: number; discount: number; taxable: number; gst: number; grandTotal: number; pieces: number; areaSqft: number;
}

export const OPENING_LABELS: Record<OpeningType, string> = {
  FIXED: 'Fixed',
  CASEMENT_L: 'Casement – hinge left', CASEMENT_R: 'Casement – hinge right',
  TILT_TURN_L: 'Tilt & Turn – hinge left', TILT_TURN_R: 'Tilt & Turn – hinge right',
  TOP_HUNG: 'Top hung',
  SLIDING_L: 'Sliding ← left', SLIDING_R: 'Sliding → right',
  DOOR_L: 'Door leaf – hinge left', DOOR_R: 'Door leaf – hinge right',
};

export const isOpening = (o: OpeningType) => o !== 'FIXED';
export const isSliding = (o: OpeningType) => o === 'SLIDING_L' || o === 'SLIDING_R';
export const isHinged = (o: OpeningType) => /CASEMENT|TILT_TURN|DOOR/.test(o);
export const hingeLeft = (o: OpeningType) => o.endsWith('_L');
