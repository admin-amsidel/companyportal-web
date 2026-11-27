/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
// Quotation sums: the same as QuoteMath.java, so the preview matches what the server saves.
import {
  BomLine, Catalog, Design, DiscountType, GstMode, LineResult, LineUnit, OPENING_LABELS, PriceBreakdown, PricedLine, QuoteLine, QuoteTotals,
} from './models';
import { calculatePrice, onTrack, trackOf } from './pricing-engine';

/** Square millimetres in a square foot. */
export const MM2_PER_SQFT = 92903.04;
/** A discount never takes more than half the subtotal. */
export const MAX_DISCOUNT_SHARE = 0.5;

const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const fin = (v: number, round: boolean) => (round ? Math.round(v) : r2(v));

export const sqftOf = (d: Design) => (d.width * d.height) / MM2_PER_SQFT;

export const UNIT_LABELS: Record<LineUnit, string> = { SQFT: 'Sq ft', NOS: 'Nos', RFT: 'Rft', QTY: 'Qty', LUMPSUM: 'Lump sum' };

/** A design's costing: as calculated, or with the hand-edited lines and margin. */
export function costing(cat: Catalog, l: QuoteLine): PriceBreakdown {
  const base = calculatePrice(cat, l.design!);
  const edited = !!l.costLines?.length;
  if (!edited && l.marginPct == null) return base;
  const margin = l.marginPct != null ? Math.max(0, Math.min(300, l.marginPct)) : cat.settings.marginPct;
  return fromLines(base, edited ? l.costLines! : base.lines, margin, edited);
}

/** Every line is its quantity times its rate; the cost is their sum, then the margin. */
export function fromLines(base: PriceBreakdown, input: BomLine[], marginPct: number, edited: boolean): PriceBreakdown {
  let material = 0, wastage = 0, labour = 0;
  const lines = input.map((b) => {
    const qty = r3(Math.max(0, +b.qty || 0)), rate = r2(Math.max(0, +b.rate || 0)), amount = r2(qty * rate);
    const category = b.category?.trim() ? b.category : 'OTHER';
    if (category === 'WASTAGE') wastage += amount;
    else if (category === 'LABOUR') labour += amount;
    else material += amount;
    return { category, description: b.description ?? '', qty, unit: b.unit ?? '', rate, amount };
  });
  const cost = r2(material + wastage + labour);
  const margin = r2((cost * marginPct) / 100);
  const unitPrice = Math.round(cost + margin);
  return {
    lines, areaSqm: base.areaSqm, materialCost: r2(material), wastage: r2(wastage), labour: r2(labour), installation: 0,
    costPerUnit: cost, marginAmount: margin, unitPrice, quantity: base.quantity, lineTotal: unitPrice * base.quantity,
    warnings: edited ? [...base.warnings, 'Costing edited by hand'] : base.warnings,
  };
}

/** One line's result; a heading has none. */
export function lineResult(cat: Catalog, l: QuoteLine, roundLines: boolean): LineResult | null {
  if (l.kind === 'SECTION') return null;
  if (l.kind === 'ITEM') {
    const rate = Math.max(0, +(l.rate ?? 0) || 0);
    const unit = l.unit ?? 'NOS';
    const lump = unit === 'LUMPSUM' || l.qty == null;
    const qty = lump ? 0 : Math.max(0, +l.qty! || 0);
    return { unit: lump ? 'LUMPSUM' : unit, qty: lump ? null : r3(qty), rate, unitPrice: rate, total: fin(lump ? rate : qty * rate, roundLines), areaSqft: null, price: null };
  }
  const d = l.design!;
  const price = costing(cat, l);
  const area = sqftOf(d);
  const qty = Math.max(1, d.quantity || 1);
  if (l.pricing === 'SQFT') {
    const rate = Math.max(0, +(l.ratePerSqft ?? 0) || 0);
    const unitPrice = r2(area * rate);
    return { unit: 'SQFT', qty: r3(area * qty), rate, unitPrice, total: fin(unitPrice * qty, roundLines), areaSqft: r3(area), price };
  }
  return { unit: 'NOS', qty, rate: price.unitPrice, unitPrice: price.unitPrice, total: fin(price.unitPrice * qty, roundLines), areaSqft: r3(area), price };
}

export function computeTotals(lines: PricedLine[], transport: number, discountValue: number, type: DiscountType, mode: GstMode, gstPct: number): QuoteTotals {
  let sub = 0, area = 0, pieces = 0;
  for (const p of lines) {
    if (!p.result) continue;
    sub += p.result.total;
    if (p.line.kind === 'DESIGN' && p.line.design) {
      const q = Math.max(1, p.line.design.quantity || 1);
      pieces += q;
      area += sqftOf(p.line.design) * q;
    }
  }
  sub = r2(sub);
  const dv = Math.max(0, +discountValue || 0);
  const discount = r2(Math.min(sub * MAX_DISCOUNT_SHARE, type === 'AMT' ? dv : (sub * dv) / 100));
  const tr = r2(Math.max(0, +transport || 0));
  const taxable = r2(sub - discount + tr);
  const gst = mode === 'ADD' ? r2((taxable * Math.max(0, +gstPct || 0)) / 100) : 0;
  return { subtotal: sub, transport: tr, discount, taxable, gst, grandTotal: r2(taxable + gst), pieces, areaSqft: r2(area) };
}

/** "4 x 3 ft" or "1200 x 1500 mm" in mm; without a unit, small numbers are feet. */
export function sizeToMm(s: string | null | undefined): { w: number; h: number } | null {
  const m = String(s ?? '').toLowerCase().match(/([\d.]+)\s*(?:x|\*|×)\s*([\d.]+)\s*(mm|cm|m|ft|feet|in|inch)?/);
  if (!m) return null;
  const a = +m[1], b = +m[2], u = m[3] || (a < 30 && b < 30 ? 'ft' : 'mm');
  const f = ({ mm: 1, cm: 10, m: 1000, ft: 304.8, feet: 304.8, in: 25.4, inch: 25.4 } as Record<string, number>)[u];
  return { w: Math.round(a * f), h: Math.round(b * f) };
}

/** The sq ft of a typed size times the pieces; null when the size cannot be read. */
export function sizeSqft(size: string | null | undefined, nos: number | null | undefined): number | null {
  const mm = sizeToMm(size);
  if (!mm) return null;
  return r2(((mm.w * mm.h) / MM2_PER_SQFT) * (nos && nos > 0 ? nos : 1));
}

/** Indian grouping, up to two decimals: 1,23,456.5 */
export function num(n: number): string {
  const v = r2(+n || 0);
  return v.toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
}

/** Always two decimals: 1,23,456.50 */
export function n2(n: number): string {
  return (+n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** "Rupees One Lakh Twenty Thousand and Fifty Paise Only" */
export function rupeesInWords(n: number): string {
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen',
    'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x: number) => (x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? ' ' + a[x % 10] : ''));
  const three = (x: number) => (x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' : '') : '') + (x % 100 ? two(x % 100) : '');
  const conv = (x: number): string => {
    if (!x) return 'Zero';
    const s: string[] = [];
    const cr = Math.floor(x / 1e7); x %= 1e7;
    const lk = Math.floor(x / 1e5); x %= 1e5;
    const th = Math.floor(x / 1e3); x %= 1e3;
    if (cr) s.push(conv(cr) + ' Crore');
    if (lk) s.push(two(lk) + ' Lakh');
    if (th) s.push(two(th) + ' Thousand');
    if (x) s.push(three(x));
    return s.join(' ');
  };
  const r = Math.floor(n), p = Math.round((n - r) * 100);
  return 'Rupees ' + conv(r) + (p ? ' and ' + two(p) + ' Paise' : '') + ' Only';
}

/** "Casement – 3 Panels", "Sliding – 3 Panels / 3 Track" */
export function typeText(d: Design): string {
  if (d.productType === 'FRAME') return 'Frame only';
  const kinds = new Set(d.panels.map((p) => OPENING_LABELS[p.opening].split(' –')[0].split(' ←')[0].split(' →')[0]));
  const n = d.panels.length;
  const tracks = d.tracks ? ` / ${d.tracks} Track` : '';
  return `${[...kinds].join(' + ')}${n > 1 ? ` – ${n} Panels` : ''}${tracks}`;
}

/** "600 + 600 + 600 = 1800 mm" for more than one column; else null. */
export function shutterText(d: Design): string | null {
  return d.productType !== 'FRAME' && d.columns.length > 1 ? `${d.columns.join(' + ')} = ${d.width} mm` : null;
}

/** Sliding channels, left to right, for the specification. */
export function channelText(d: Design): string | null {
  if (!d.tracks) return null;
  const list: number[] = [];
  d.rows.forEach((_, r) => d.columns.forEach((_, c) => { if (onTrack(d, r, c)) list.push(trackOf(d, r, c)); }));
  return `${d.tracks}-track frame` + (list.length ? ` · channels ${list.join(', ')} (left to right, 1 = front)` : '');
}

/** The openings: "2 × Casement – hinge left, 1 × Fixed (solid)" */
export function openingsText(d: Design): string {
  const count = new Map<string, number>();
  d.panels.forEach((p) => {
    const k = OPENING_LABELS[p.opening] + (p.fill === 'SOLID' ? ' (solid)' : '');
    count.set(k, (count.get(k) ?? 0) + 1);
  });
  return [...count].map(([k, n]) => `${n} × ${k}`).join(', ');
}

/** Numbered terms: "a." / "b." lines are sub-points of the one before. */
export function numberedList(text: string): { n: number | null; letter: string | null; text: string }[] {
  let k = 0;
  return (text ?? '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean).map((s) => {
    const sub = s.match(/^([a-z])[.)]\s*(.*)$/i);
    if (sub) return { n: null, letter: sub[1].toLowerCase(), text: sub[2] };
    return { n: ++k, letter: null, text: s };
  });
}

/** Bullet lines of a text, without a leading "*". */
export function bullets(text: string | null | undefined): string[] {
  return (text ?? '').split(/\r?\n/).map((s) => s.trim().replace(/^\*\s*/, '')).filter(Boolean);
}
