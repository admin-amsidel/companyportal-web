/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Catalog, Customer, Design, DiscountType, GstMode, PricedLine, QuoteFormat, QuoteOptions, QuoteTotals } from './models';
import { channelText, openingsText, sqftOf, typeText } from './quote-math';
import { defaultOptions } from './quote-texts';
import { Letterhead, WindowQuoteView } from './window-quote.service';
import { WindowQuoteStore } from './window-quote.store';

/** Everything a printed quotation shows, from the quotation being made or from a saved one. */
export interface QuoteDocData {
  number: string | null;
  date: string;
  validUntil: string | null;
  brand: Letterhead | null;
  customer: Customer;
  format: QuoteFormat;
  options: QuoteOptions;
  lines: PricedLine[];
  totals: QuoteTotals;
  discountType: DiscountType;
  discountValue: number;
  gstMode: GstMode;
  gstPct: number;
  createdBy: string | null;
}

const today = () => new Date().toISOString().slice(0, 10);

export function docFromDraft(s: WindowQuoteStore): QuoteDocData {
  return {
    number: null, date: today(), validUntil: null, brand: s.brand(), customer: s.customer(), format: s.format(), options: s.options(),
    lines: s.priced(), totals: s.totals(), discountType: s.discountType(), discountValue: s.discountValue(), gstMode: s.gstMode(),
    gstPct: s.gstPct(), createdBy: null,
  };
}

export function docFromSaved(q: WindowQuoteView, format: QuoteFormat): QuoteDocData {
  let pieces = 0, area = 0;
  q.lines.forEach((p) => {
    if (p.line.kind === 'DESIGN' && p.line.design) {
      const n = Math.max(1, p.line.design.quantity || 1);
      pieces += n;
      area += sqftOf(p.line.design) * n;
    }
  });
  return {
    number: q.number, date: q.quoteDate, validUntil: q.validUntil, brand: q.brand, customer: q, format, options: q.options ?? defaultOptions(q.brand),
    lines: q.lines,
    totals: { subtotal: q.subtotal, transport: q.transport, discount: q.discount, taxable: q.subtotal - q.discount + q.transport, gst: q.gst,
      grandTotal: q.grandTotal, pieces, areaSqft: Math.round(area * 100) / 100 },
    discountType: q.discountType, discountValue: q.discountValue, gstMode: q.gstMode, gstPct: q.gstPct, createdBy: q.createdBy,
  };
}

/** Names from the catalogue, for the printed specification. */
export function specOf(cat: Catalog | null, d: Design) {
  const m = cat?.materials.find((x) => x.code === d.material);
  const s = m?.series.find((x) => x.code === d.series) ?? m?.series[0];
  return {
    material: m?.name ?? d.material,
    product: { WINDOW: 'Window', DOOR: 'Door', FRAME: 'Frame' }[d.productType],
    series: s ? `${s.name}, ${s.frameDepth} mm deep` : d.series,
    seriesName: s?.name ?? d.series,
    color: cat?.colors.find((c) => c.code === d.color)?.name ?? d.color,
    glass: d.productType === 'FRAME' ? '—' : cat?.glass.find((g) => g.code === d.glass)?.name ?? d.glass,
    type: typeText(d),
    openings: d.productType === 'FRAME' ? null : openingsText(d),
    channels: channelText(d),
    extras: [d.mesh && 'Mosquito mesh', d.installation && 'Installation'].filter(Boolean).join(', ') || null,
  };
}

/** "dd/mm/yyyy" (or another separator) from an ISO date. */
export const dmy = (iso: string | null | undefined, sep = '/') => (iso ? iso.slice(0, 10).split('-').reverse().join(sep) : '');
