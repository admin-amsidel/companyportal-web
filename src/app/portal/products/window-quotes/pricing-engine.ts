/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
// Client-side mirror of PricingEngine.java — used for instant preview and offline mode.
// The server re-prices every item when a quotation is saved; that result is authoritative.
import { Catalog, Design, PriceBreakdown, BomLine, isOpening, isSliding, Panel } from './models';

const SASH_OVERLAP = 8;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function panelAt(d: Design, row: number, col: number): Panel {
  return d.panels?.[row * d.columns.length + col] ?? { opening: 'FIXED', fill: 'GLASS' };
}

/** A row with at least one sliding sash. */
export function rowSlides(d: Design, row: number): boolean {
  return d.columns.some((_, c) => isSliding(panelAt(d, row, c).opening));
}

/** The panel runs in a sliding channel: a sliding sash, or (with the channels set) a fixed sash in a sliding row. */
export function onTrack(d: Design, row: number, col: number): boolean {
  const p = panelAt(d, row, col);
  if (isSliding(p.opening)) return true;
  return !!d.tracks && d.tracks > 1 && p.opening === 'FIXED' && d.productType !== 'FRAME' && rowSlides(d, row);
}

/** The panel's channel, 1 = front (outside) … tracks = back (inside); without its own, the panels alternate. Needs d.tracks. */
export function trackOf(d: Design, row: number, col: number): number {
  const n = Math.max(2, d.tracks ?? 2);
  const own = panelAt(d, row, col).track;
  if (own && own >= 1) return Math.min(own, n);
  let idx = 0;
  for (let c = 0; c < col; c++) if (onTrack(d, row, c)) idx++;
  return (idx % n) + 1;
}

export function normalise(parts: number[] | undefined, total: number, what: string, warnings: string[]): number[] {
  if (!parts || parts.length === 0) return [total];
  const out = [...parts];
  const sum = out.reduce((a, b) => a + b, 0);
  if (sum !== total) {
    const last = out[out.length - 1] + (total - sum);
    if (last <= 0) {
      warnings.push(`Invalid ${what}, divided equally`);
      const n = out.length, each = Math.floor(total / n);
      out.fill(each);
      out[n - 1] = total - each * (n - 1);
    } else {
      warnings.push(`Adjusted last of ${what} by ${total - sum}mm to match overall size`);
      out[out.length - 1] = last;
    }
  }
  return out;
}

export function calculatePrice(cat: Catalog, d: Design): PriceBreakdown {
  const warnings: string[] = [];
  const mat = cat.materials.find(m => m.code === d.material);
  if (!mat) throw new Error('Unknown material ' + d.material);
  let ps = mat.series.find(s => s.code === d.series);
  if (!ps) { ps = mat.series[0]; warnings.push('Series not found, using ' + ps.code); }
  const color = cat.colors.find(c => c.code === d.color) ?? { surchargePct: 0 };
  const glass = cat.glass.find(g => g.code === d.glass) ?? { name: 'No glass', ratePerSqm: 0 };
  const st = cat.settings;

  const W = d.width, H = d.height;
  const cols = normalise(d.columns, W, 'column widths', warnings);
  const rows = normalise(d.rows, H, 'row heights', warnings);
  let nc = cols.length, nr = rows.length;
  const F = ps.frameFace, M = ps.mullionFace, S = ps.sashFace;
  const cf = 1 + color.surchargePct / 100;

  const frameOnly = d.productType === 'FRAME';
  if (frameOnly) { nc = 0; nr = 1; }

  const frameMm = frameOnly ? 2 * H + W : 2 * (W + H);
  let mullionMm = 0;
  for (let r = 0; r < nr; r++)
    for (let c = 1; c < nc; c++) {
      const both = onTrack(d, r, c - 1) && onTrack(d, r, c);   // sashes meet at an interlock, not a mullion
      if (!both) mullionMm += rows[r];
    }
  mullionMm += (nr - 1) * W;

  let sashMm = 0, glassSqm = 0, solidSqm = 0, openingSqm = 0;
  const hw = new Map<string, [number, number]>();

  for (let r = 0; r < nr; r++)
    for (let c = 0; c < nc; c++) {
      const p = panelAt(d, r, c);
      const cw = cols[c], ch = rows[r];
      const dl = c === 0 ? F : M / 2, dr = c === nc - 1 ? F : M / 2;
      const dt = r === 0 ? F : M / 2, db = r === nr - 1 ? F : M / 2;
      const clearW = cw - dl - dr, clearH = ch - dt - db;
      let gw = clearW, gh = clearH;
      if (isOpening(p.opening) || onTrack(d, r, c)) {
        const sw = clearW + 2 * SASH_OVERLAP, sh = clearH + 2 * SASH_OVERLAP;
        sashMm += 2 * (sw + sh);
        gw = sw - 2 * S; gh = sh - 2 * S;
        if (isOpening(p.opening)) openingSqm += cw * ch / 1e6;
      }
      const a = Math.max(0, gw) * Math.max(0, gh) / 1e6;
      if (p.fill === 'SOLID') solidSqm += a; else glassSqm += a;
      const h = cat.hardware.find(x => x.opening === p.opening);
      if (h) { const e = hw.get(h.name) ?? [0, h.price]; e[0]++; hw.set(h.name, e); }
    }

  const lines: BomLine[] = [];
  const add = (category: string, description: string, qty: number, unit: string, rate: number) => {
    const q = r3(qty), rt = r2(rate), amount = r2(q * rt);
    lines.push({ category, description, qty: q, unit, rate: rt, amount });
    return amount;
  };

  let profileCost = 0;
  // a frame with more than two sliding channels: the frame rate grows with the channels (rate is for 2)
  const tracks = !frameOnly && d.tracks && d.tracks > 2 && rows.some((_, r) => rowSlides(d, r)) ? d.tracks : 2;
  profileCost += add('PROFILE', `${ps.name} - outer frame${tracks > 2 ? ` (${tracks}-track)` : ''}`, frameMm / 1000, 'm', ps.frameRatePerM * cf * tracks / 2);
  if (mullionMm > 0) profileCost += add('PROFILE', 'Mullion / transom', mullionMm / 1000, 'm', ps.mullionRatePerM * cf);
  if (sashMm > 0 && ps.sashRatePerM > 0) profileCost += add('PROFILE', 'Sash / shutter profile', sashMm / 1000, 'm', ps.sashRatePerM * cf);
  if (mat.reinforcementRatePerM > 0)
    profileCost += add('PROFILE', 'Steel reinforcement', (frameMm + mullionMm + sashMm) / 1000, 'm', mat.reinforcementRatePerM);

  if (glassSqm > 0) {
    if (glass.ratePerSqm <= 0) warnings.push('Glass panels present but no glass type selected');
    else add('GLASS', glass.name, glassSqm, 'sqm', glass.ratePerSqm);
  }
  if (solidSqm > 0) add('PANEL', `${mat.name} solid panel / board`, solidSqm, 'sqm', mat.solidPanelRatePerSqm * cf);
  hw.forEach(([count, price], name) => add('HARDWARE', name, count, 'set', price));
  if (d.mesh && openingSqm > 0) add('ACCESSORY', 'Mosquito mesh', openingSqm, 'sqm', st.meshRatePerSqm);

  const materialCost = lines.reduce((s, l) => s + l.amount, 0);
  const wastage = r2(profileCost * st.wastagePct / 100);
  lines.push({ category: 'WASTAGE', description: `Profile cutting wastage ${st.wastagePct.toFixed(1)}%`, qty: 1, unit: 'lot', rate: wastage, amount: wastage });

  const areaSqm = W * H / 1e6;
  const labour = r2(areaSqm * mat.labourRatePerSqm);
  lines.push({ category: 'LABOUR', description: 'Fabrication labour', qty: r3(areaSqm), unit: 'sqm', rate: mat.labourRatePerSqm, amount: labour });
  let installation = 0;
  if (d.installation) {
    installation = r2(areaSqm * st.installationRatePerSqm);
    lines.push({ category: 'LABOUR', description: 'Installation at site', qty: r3(areaSqm), unit: 'sqm', rate: st.installationRatePerSqm, amount: installation });
  }

  const cost = r2(materialCost + wastage + labour + installation);
  const margin = r2(cost * st.marginPct / 100);
  const unitPrice = Math.round(cost + margin);
  const quantity = Math.max(1, d.quantity);
  return {
    lines, areaSqm: r3(areaSqm), materialCost: r2(materialCost), wastage, labour, installation,
    costPerUnit: cost, marginAmount: margin, unitPrice, quantity, lineTotal: unitPrice * quantity, warnings,
  };
}
