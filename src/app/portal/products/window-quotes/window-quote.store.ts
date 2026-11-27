/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { computed, Injectable, signal } from '@angular/core';
import { Catalog, Customer, Design, DiscountType, GstMode, PricedLine, ProfileSeries, QuoteFormat, QuoteLine, QuoteOptions } from './models';
import { computeTotals, lineResult } from './quote-math';
import { defaultOptions } from './quote-texts';
import { Letterhead, WindowQuoteView } from './window-quote.service';

const EMPTY_CUSTOMER: Customer = { customerName: '', customerPhone: '', customerEmail: '', siteAddress: '', notes: '' };

/**
 * The door & window quotation being made: the catalogue, the brand, the lines (designs, items and headings), the
 * customer, transport, discount, GST, the printed texts, and the design line being changed. Kept while the person moves
 * around the portal, so a half-made quotation is not lost.
 */
@Injectable({ providedIn: 'root' })
export class WindowQuoteStore {
  readonly catalog = signal<Catalog | null>(null);
  readonly brands = signal<Letterhead[]>([]);
  readonly brandId = signal<number | null>(null);

  readonly format = signal<QuoteFormat>('DESIGN');
  readonly lines = signal<QuoteLine[]>([]);
  /** The design line being changed in the configurator; null = a new one. */
  readonly editingIndex = signal<number | null>(null);
  readonly customer = signal<Customer>({ ...EMPTY_CUSTOMER });
  readonly transport = signal(0);
  readonly discountValue = signal(0);
  readonly discountType = signal<DiscountType>('PCT');
  readonly gstMode = signal<GstMode>('ADD');
  readonly gstPct = signal(18);
  readonly options = signal<QuoteOptions>(defaultOptions(null));
  /** The texts were changed by hand: a brand's saved texts no longer replace them. */
  readonly optionsEdited = signal(false);
  /** The saved quotation on show (read only). */
  readonly saved = signal<WindowQuoteView | null>(null);

  readonly brand = computed(() => {
    const list = this.brands();
    return list.find((b) => b.id === this.brandId()) ?? (list.length === 1 ? list[0] : null);
  });
  readonly currency = computed(() => this.brand()?.currency ?? this.catalog()?.currency ?? 'INR');

  readonly priced = computed<PricedLine[]>(() => {
    const cat = this.catalog();
    const round = this.options().roundLines;
    return cat ? this.lines().map((line) => ({ line, result: lineResult(cat, line, round) })) : [];
  });
  readonly pricedCount = computed(() => this.lines().filter((l) => l.kind !== 'SECTION').length);
  readonly totals = computed(() =>
    computeTotals(this.priced(), this.transport(), this.discountValue(), this.discountType(), this.gstMode(), this.gstPct()));

  series(d: Design): ProfileSeries | undefined {
    const m = this.catalog()?.materials.find((x) => x.code === d.material);
    return m?.series.find((s) => s.code === d.series) ?? m?.series[0];
  }

  colorHex(d: Design): string {
    return this.catalog()?.colors.find((c) => c.code === d.color)?.hex ?? '#f4f4f2';
  }

  /** Adds the design line, or puts it back where it was being changed. */
  upsert(line: QuoteLine): void {
    const i = this.editingIndex();
    this.lines.update((list) => (i === null ? [...list, line] : list.map((x, k) => (k === i ? line : x))));
    this.editingIndex.set(null);
  }

  patch(i: number, p: Partial<QuoteLine>): void {
    this.lines.update((list) => list.map((x, k) => (k === i ? { ...x, ...p } : x)));
  }

  add(line: QuoteLine): void {
    this.lines.update((list) => [...list, line]);
  }

  remove(i: number): void {
    this.lines.update((l) => l.filter((_, k) => k !== i));
    const e = this.editingIndex();
    if (e === i) this.editingIndex.set(null);
    else if (e !== null && e > i) this.editingIndex.set(e - 1);
  }

  move(i: number, by: number): void {
    const j = i + by;
    this.lines.update((l) => {
      if (j < 0 || j >= l.length) return l;
      const next = [...l];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }

  setOptions(p: Partial<QuoteOptions>): void {
    this.options.update((o) => ({ ...o, ...p }));
    this.optionsEdited.set(true);
  }

  /** A fresh quotation; the texts stay (they rarely change between quotations), the project does not. */
  reset(): void {
    this.lines.set([]);
    this.editingIndex.set(null);
    this.customer.set({ ...EMPTY_CUSTOMER });
    this.transport.set(0);
    this.discountValue.set(0);
    this.discountType.set('PCT');
    this.options.update((o) => ({ ...o, project: '' }));
    this.saved.set(null);
  }
}
