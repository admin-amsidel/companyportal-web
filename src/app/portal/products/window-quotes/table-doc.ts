/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, inject, input } from '@angular/core';
import { API_BASE } from '../../portal.config';
import { brandLogoUrl } from '../../portal.models';
import { bullets, num, rupeesInWords, UNIT_LABELS } from './quote-math';
import { dmy, QuoteDocData, specOf } from './quote-doc';
import { WindowQuoteStore } from './window-quote.store';

interface Row {
  kind: 'SECTION' | 'ITEM';
  sl?: number;
  title: string;
  points: string[];
  qty?: string;
  rate?: string;
  total?: string;
}

/**
 * The Table format quotation: the letterhead in a bordered box, the client, the particulars (SL No, item with its
 * points, quantity in its unit, rate, total; section headings across), the totals with GST and the amount in words, the
 * terms, the bank details and the signatory.
 */
@Component({
  selector: 'app-quote-table-doc',
  template: `
    @let d = doc();
    <article class="tdoc">
      <table class="box">
        <tr><td class="logo">@if (logo(); as src) { <img [src]="src" alt="" /> }</td><td class="co">{{ d.brand?.name ?? 'Choose a brand' }}</td></tr>
        @if (contact()) { <tr><td colspan="2" class="ctr b small pre">{{ contact() }}</td></tr> }
        @if (d.brand?.gstNumber) { <tr><td colspan="2" class="ctr b small">GSTIN: {{ d.brand!.gstNumber }}</td></tr> }
        <tr><td colspan="2" class="ctr b title">Quotation</td></tr>
      </table>
      <table class="box">
        <colgroup><col style="width: 63%" /><col /></colgroup>
        <tr><td class="b">Client Name: {{ d.customer.customerName }}</td><td class="b r">Date: {{ date() }}</td></tr>
        <tr><td class="b">Address: {{ d.customer.siteAddress }}</td><td class="b r">Quot. No: {{ d.number ?? 'DRAFT' }}</td></tr>
        <tr><td class="b">Ph: {{ d.customer.customerPhone }}</td><td class="b r">@if (d.options.place) { Place: {{ d.options.place }} }</td></tr>
      </table>
      <table class="box pt">
        <colgroup><col style="width: 7%" /><col style="width: 55%" /><col style="width: 12.6%" /><col style="width: 12.6%" /><col /></colgroup>
        <thead><tr><th>SL No</th><th>PARTICULARS</th><th>QTY</th><th>RATE/UNIT</th><th>TOTAL</th></tr></thead>
        <tbody>
          @for (r of rows(); track $index) {
            @if (r.kind === 'SECTION') {
              <tr class="keep"><td colspan="5" class="ctr b sec">{{ r.title }}</td></tr>
            } @else {
              <tr class="keep">
                <td class="ctr b">{{ r.sl }}</td>
                <td><div class="b it">{{ r.title }}</div>@for (p of r.points; track $index) { <div class="pt-line">* {{ p }}</div> }</td>
                <td class="ctr">{{ r.qty }}</td><td class="ctr">{{ r.rate }}</td><td class="ctr">{{ r.total }}</td>
              </tr>
            }
          } @empty { <tr><td colspan="5" class="ctr muted">No particulars yet.</td></tr> }
          @if (d.totals.transport > 0) { <tr><td></td><td class="b">Transportation Cost</td><td class="ctr">-</td><td class="ctr">-</td><td class="ctr">{{ n(d.totals.transport) }}</td></tr> }
          @if (d.totals.discount > 0 || d.gstMode === 'ADD') {
            <tr class="ft"><td colspan="4" class="ctr b">SUB TOTAL</td><td class="ctr b">{{ n(d.totals.subtotal + d.totals.transport) }}</td></tr>
            @if (d.totals.discount > 0) {
              <tr class="ft"><td colspan="4" class="ctr b">DISCOUNT@if (d.discountType === 'PCT') { ({{ d.discountValue }}%) }</td><td class="ctr b">- {{ n(d.totals.discount) }}</td></tr>
            }
            @if (d.gstMode === 'ADD') {
              @if (d.options.gstSplit) {
                <tr class="ft"><td colspan="4" class="ctr b">CGST ({{ d.gstPct / 2 }}%)</td><td class="ctr b">{{ n(d.totals.gst / 2) }}</td></tr>
                <tr class="ft"><td colspan="4" class="ctr b">SGST ({{ d.gstPct / 2 }}%)</td><td class="ctr b">{{ n(d.totals.gst / 2) }}</td></tr>
              } @else {
                <tr class="ft"><td colspan="4" class="ctr b">GST ({{ d.gstPct }}%)</td><td class="ctr b">{{ n(d.totals.gst) }}</td></tr>
              }
            }
          }
          <tr class="ft"><td colspan="4" class="ctr b big">TOTAL</td><td class="ctr b big">{{ n(d.totals.grandTotal) }}</td></tr>
          <tr><td colspan="5" class="b small">Amount in words: {{ words() }}</td></tr>
        </tbody>
      </table>
      @if (terms().length) {
        <div class="terms">@for (t of terms(); track $index) { <div>* {{ t }}</div> }</div>
      }
      <div class="foot">
        @if (bank().length) {
          <table class="box bank">
            <tr><td colspan="2" class="ctr b">Bank Details</td></tr>
            @for (b of bank(); track b[0]) { <tr><td class="b">{{ b[0] }} :</td><td class="b">{{ b[1] }}</td></tr> }
          </table>
        } @else { <span></span> }
        <div class="sign"><b>For {{ d.brand?.name }}</b><span>Authorised Signatory</span></div>
      </div>
    </article>
  `,
  styles: `
    :host { display: block; }
    .tdoc { background: #fff; color: #000; font: 12.5px/1.35 Helvetica, Arial, sans-serif; padding: 16px; border: 1px solid var(--line); border-radius: 10px;
      box-shadow: var(--shadow); overflow-x: auto; }
    table.box { width: 100%; min-width: 640px; border-collapse: collapse; }
    table.box + table.box { margin-top: -1px; }
    .box td, .box th { border: 1px solid #000; padding: 5px 6px; vertical-align: middle; }
    .logo { width: 26%; height: 96px; text-align: center; }
    .logo img { max-width: 92px; max-height: 92px; object-fit: contain; }
    .co { font-size: 22px; font-weight: 700; text-align: center; }
    .ctr { text-align: center; } .r { text-align: right; } .b { font-weight: 700; } .small { font-size: 11px; } .pre { white-space: pre-line; }
    .title { font-size: 14px; } .big { font-size: 14px; } .muted { color: #777; }
    .pt th { font-weight: 700; text-align: center; }
    .sec { font-size: 13.5px; }
    .it { font-size: 12.5px; margin-bottom: 2px; }
    .pt-line { font-size: 11px; padding-left: 6px; }
    .terms { border: 1px solid #000; border-top: 0; padding: 5px 7px; font-size: 11px; min-width: 640px; }
    .foot { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; margin-top: 18px; min-width: 640px; }
    .bank { width: 60% !important; min-width: 0 !important; font-size: 11.5px; }
    .bank td:first-child { width: 32%; }
    .sign { display: grid; gap: 54px; text-align: right; font-size: 12.5px; }
    .keep { break-inside: avoid; page-break-inside: avoid; }
    .pt thead { display: table-header-group; }
    @media print { .tdoc { border: 0; box-shadow: none; padding: 0; border-radius: 0; overflow: visible; } }
  `,
})
export class QuoteTableDoc {
  private readonly store = inject(WindowQuoteStore);
  readonly doc = input.required<QuoteDocData>();

  protected readonly n = num;
  protected readonly logo = computed(() => {
    const b = this.doc().brand;
    return b ? brandLogoUrl(b.id, b.logoUpdatedAt, API_BASE) : null;
  });
  protected readonly date = computed(() => dmy(this.doc().date));
  protected readonly words = computed(() => rupeesInWords(this.doc().totals.grandTotal));
  protected readonly contact = computed(() => {
    const b = this.doc().brand, o = this.doc().options;
    const line = [b?.phone && 'Ph: ' + b.phone, b?.email && 'Email: ' + b.email, o.website && 'Web: ' + o.website].filter(Boolean).join('   |   ');
    return [b?.address, line].filter(Boolean).join('\n');
  });
  protected readonly terms = computed(() => bullets(this.doc().options.termsTable));
  protected readonly bank = computed(() => {
    const o = this.doc().options;
    return ([['Account Name', o.bankAccountName], ['A/C No.', o.bankAccountNo], ['Bank Name', o.bankName], ['Branch', o.bankBranch], ['IFSC Code', o.bankIfsc]] as [string, string][])
      .filter((r) => r[1]?.trim());
  });

  protected readonly rows = computed<Row[]>(() => {
    const cat = this.store.catalog();
    let sl = 0;
    return this.doc().lines.map(({ line: l, result: r }) => {
      if (l.kind === 'SECTION' || !r) return { kind: 'SECTION', title: l.title ?? '', points: [] };
      sl++;
      const lump = r.unit === 'LUMPSUM';
      const qty = lump ? '-' : `${num(r.qty ?? 0)}${r.unit === 'QTY' ? '' : ' ' + UNIT_LABELS[r.unit]}`;
      if (l.kind === 'DESIGN' && l.design) {
        const s = specOf(cat, l.design), d = l.design;
        const title = `${d.label} — ${s.material} ${s.product} (${d.width} x ${d.height} mm${d.quantity > 1 ? ' - ' + d.quantity + ' Nos' : ''})`;
        const points = [`Profile: ${s.series}`, `Colour: ${s.color}`, ...(d.productType !== 'FRAME' ? [`Glass: ${s.glass}`, `Type: ${s.type}`] : []),
          ...(s.channels ? [`Sliding: ${s.channels}`] : []), ...(s.extras ? [`Extras: ${s.extras}`] : []), ...bullets(l.description)];
        return { kind: 'ITEM', sl, title, points, qty, rate: num(r.rate), total: num(r.total) };
      }
      const title = (l.title ?? '') + (l.size ? ` (${l.size}${(l.nos ?? 1) > 1 ? ' - ' + l.nos + ' Nos' : ''})` : '');
      return { kind: 'ITEM', sl, title, points: bullets(l.description), qty, rate: lump ? '-' : num(r.rate), total: num(r.total) };
    });
  });
}
