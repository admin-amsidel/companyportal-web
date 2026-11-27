/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { API_BASE } from '../../portal.config';
import { brandLogoUrl } from '../../portal.models';
import { Design, LineResult, QuoteLine } from './models';
import { QuoteDrawing } from './quote-drawing';
import { bullets, n2, num, numberedList, rupeesInWords, shutterText, UNIT_LABELS } from './quote-math';
import { dmy, QuoteDocData, specOf } from './quote-doc';
import { WindowQuoteStore } from './window-quote.store';

interface Block {
  kind: 'SECTION' | 'DESIGN' | 'ITEM';
  line: QuoteLine;
  result: LineResult | null;
  spec?: ReturnType<typeof specOf>;
  shutters?: string | null;
  profile?: string[];
  accessories?: string[];
}

/**
 * The Design layout quotation: the letterhead and quote line on every printed page, a cover letter, a block per door or
 * window (its details, front and top drawings, computed values, profile and accessories), other items, the quote
 * total, then the terms with the bank details, the pre-requisites for installation and the customer's acceptance.
 */
@Component({
  selector: 'app-quote-design-doc',
  imports: [NgTemplateOutlet, QuoteDrawing],
  template: `
    @let d = doc();
    <table class="ddoc">
      <thead>
        <tr><td>
          <header class="dh">
            @if (logo(); as src) { <img [src]="src" alt="" /> } @else { <span></span> }
            <div class="co">
              <b class="name">{{ d.brand?.name ?? 'Choose a brand' }}</b>
              @if (d.brand?.address) { <span>{{ d.brand!.address }}</span> }
              @if (d.brand?.phone) { <span>Contact No. : {{ d.brand!.phone }}</span> }
              @if (d.brand?.email) { <span>Email : {{ d.brand!.email }}</span> }
              @if (d.options.website) { <span>Website : {{ d.options.website }}</span> }
              @if (d.brand?.gstNumber) { <span>GSTIN : {{ d.brand!.gstNumber }}</span> }
            </div>
          </header>
          <div class="rule"></div>
          <div class="qline">Quote No. : {{ d.number ?? 'DRAFT' }} / Project : {{ d.options.project || d.customer.customerName }} / Date : {{ date() }}</div>
        </td></tr>
      </thead>
      <tbody><tr><td>

        @if (d.options.coverLetter) {
          <section class="cover">
            <p class="b">To</p>
            <p class="b">{{ d.customer.customerName }}</p>
            @if (d.customer.siteAddress) { <p>{{ d.customer.siteAddress }}</p> }
            @if (d.customer.customerPhone) { <p>Ph: {{ d.customer.customerPhone }}</p> }
            <p class="dear">Dear Customer,</p>
            @for (p of letter(); track $index) { <p [class.sub]="p.letter">@if (p.letter) { {{ p.letter }}.&nbsp; }{{ p.text }}</p> }
            <p class="for">For <b>{{ d.brand?.name }},</b></p>
            <p class="sig">Authorized Signatory</p>
          </section>
        }

        @for (b of blocks(); track $index) {
          @switch (b.kind) {
            @case ('SECTION') { <h3 class="secbar">{{ b.line.title }}</h3> }
            @case ('DESIGN') {
              @let ds = b.line.design!;
              <section class="win">
                <table class="grid">
                  <colgroup><col style="width: 13%" /><col style="width: 34%" /><col style="width: 16%" /><col /></colgroup>
                  <tr><th>Code :</th><td>{{ b.line.code || ds.label }}</td><th>Size :</th><td>W = {{ f2(ds.width) }}; H = {{ f2(ds.height) }}</td></tr>
                  <tr><th>Name :</th><td>{{ ds.label }}</td><th>Profile System :</th><td>{{ b.spec!.seriesName }} ({{ b.spec!.material }})</td></tr>
                  <tr><th>Location :</th><td>{{ b.line.location }}</td><th>Glass :</th><td>{{ b.spec!.glass }}</td></tr>
                  @if (b.shutters) {
                    <tr><th>Shutters :</th><td>{{ ds.columns.length }} Nos</td><th>Shutter Widths :</th><td class="hl">{{ b.shutters }}</td></tr>
                  }
                </table>
                <div class="wrow">
                  <div class="wpic">
                    <app-quote-drawing [design]="ds" view="front" style="--max-h: 250px" />
                    <app-quote-drawing [design]="ds" view="top" [labels]="false" style="--max-h: 120px" />
                    <span class="cap">View From Outside</span>
                  </div>
                  <div class="wdata">
                    <table class="grid">
                      <colgroup><col style="width: 62%" /><col style="width: 24%" /><col /></colgroup>
                      <tr><th colspan="3" class="subh">Computed Values</th></tr>
                      <tr><td>Sq.Ft. per window</td><td class="r">{{ (b.result!.areaSqft ?? 0).toFixed(3) }}</td><td>Sq.Ft.</td></tr>
                      <tr><td>Value per Sq.Ft.</td><td class="r">{{ f2(perSqft(b)) }}</td><td>INR</td></tr>
                      <tr><td>Unit Price</td><td class="r">{{ f2(b.result!.unitPrice) }}</td><td>INR</td></tr>
                      <tr><td>Quantity</td><td class="r">{{ ds.quantity }}</td><td>Pcs</td></tr>
                      <tr><td>Value</td><td class="r">{{ f2(b.result!.total) }}</td><td>INR</td></tr>
                    </table>
                    <table class="grid">
                      <colgroup><col style="width: 50%" /><col /></colgroup>
                      <tr><th class="subh">Profile</th><th class="subh">Accessories</th></tr>
                      <tr><td class="top">@for (p of b.profile; track $index) { <div>{{ p }}</div> }</td>
                        <td class="top">@for (a of b.accessories; track $index) { <div>{{ a }}</div> } @empty { - }</td></tr>
                      <tr><td colspan="2">Remarks : {{ b.line.remarks || '.' }}</td></tr>
                    </table>
                  </div>
                </div>
              </section>
            }
            @case ('ITEM') {
              <section class="win item">
                <table class="grid">
                  <colgroup><col /><col style="width: 15%" /><col style="width: 15%" /><col style="width: 17%" /></colgroup>
                  <tr><th class="subh">{{ b.line.title }}@if (b.line.size) { ({{ b.line.size }}) }</th><th class="subh r">Quantity</th><th class="subh r">Rate</th><th class="subh r">Value (INR)</th></tr>
                  <tr><td>@for (p of points(b.line); track $index) { <div>* {{ p }}</div> } @empty { - }</td>
                    <td class="r">{{ qtyText(b.result!) }}</td><td class="r">{{ b.result!.unit === 'LUMPSUM' ? '-' : f2(b.result!.rate) }}</td><td class="r">{{ f2(b.result!.total) }}</td></tr>
                </table>
              </section>
            }
          }
        }

        <section class="win total">
          <table class="grid">
            <colgroup><col style="width: 70%" /><col style="width: 22%" /><col /></colgroup>
            <tr><th colspan="3" class="subh">Quote Total</th></tr>
            <tr class="b"><td>No. of Components</td><td class="r">{{ d.totals.pieces }}</td><td>Pcs</td></tr>
            <tr class="b"><td>Total Area</td><td class="r">{{ d.totals.areaSqft.toFixed(2) }}</td><td>Sq.Ft.</td></tr>
            @if (d.totals.discount > 0 || d.gstMode === 'ADD' || d.totals.transport > 0) { <tr><td>Value of Windows</td><td class="r">{{ f2(d.totals.subtotal) }}</td><td>INR</td></tr> }
            @if (d.totals.discount > 0) { <tr><td>Discount@if (d.discountType === 'PCT') { ({{ d.discountValue }}%) }</td><td class="r">- {{ f2(d.totals.discount) }}</td><td>INR</td></tr> }
            @if (d.totals.transport > 0) { <tr><td>Transportation Cost</td><td class="r">{{ f2(d.totals.transport) }}</td><td>INR</td></tr> }
            @if (d.gstMode === 'ADD') {
              @if (d.options.gstSplit) {
                <tr><td>CGST ({{ d.gstPct / 2 }}%)</td><td class="r">{{ f2(d.totals.gst / 2) }}</td><td>INR</td></tr>
                <tr><td>SGST ({{ d.gstPct / 2 }}%)</td><td class="r">{{ f2(d.totals.gst / 2) }}</td><td>INR</td></tr>
              } @else { <tr><td>GST ({{ d.gstPct }}%)</td><td class="r">{{ f2(d.totals.gst) }}</td><td>INR</td></tr> }
            }
            <tr class="b"><td>Grand Total</td><td class="r">{{ f2(d.totals.grandTotal) }}</td><td>INR</td></tr>
            <tr><td>Average Price per Sq.Ft. without GST</td><td class="r">{{ d.totals.areaSqft ? f2((d.totals.grandTotal - d.totals.gst) / d.totals.areaSqft) : '-' }}</td><td>INR</td></tr>
            <tr><td>Average Price per Sq.Ft.</td><td class="r">{{ d.totals.areaSqft ? f2(d.totals.grandTotal / d.totals.areaSqft) : '-' }}</td><td>INR</td></tr>
            <tr class="b"><td colspan="3">Amount in words: {{ words() }}</td></tr>
          </table>
        </section>

        <section class="terms">
          @if (termsList().length) {
            <h4>Terms and Conditions:-</h4>
            @for (t of termsList(); track $index) {
              @if (t.letter) { <div class="li sub"><span>{{ t.letter }}.</span>{{ t.text }}</div> }
              @else { <div class="li"><span>{{ t.n }}.</span>{{ t.text }}</div> }
              @if ($index === bankAfter()) { <ng-container [ngTemplateOutlet]="bankTpl" /> }
            }
          }
          @if (bankAfter() === -1) { <ng-container [ngTemplateOutlet]="bankTpl" /> }
          @if (prereq().length) {
            <h4>Pre-Requisites for installation of Windows:-</h4>
            @for (t of prereq(); track $index) {
              @if (t.letter) { <div class="li sub"><span>{{ t.letter }}.</span>{{ t.text }}</div> }
              @else { <div class="li"><span>{{ t.n }}.</span>{{ t.text }}</div> }
            }
          }
          <p class="accept">I hereby accept the estimate as per the above mentioned price and specifications. I have read and understood the terms &amp; conditions and agree to them.</p>
          <div class="signs"><span>Authorized Signatory</span><span>Signature of Customer</span></div>
        </section>

        <ng-template #bankTpl>
          @if (bank().length) {
            <div class="bank"><b>Bank Details :</b>
              @for (r of bank(); track r[0]) { <div><span>{{ r[0] }}</span>:&nbsp; {{ r[1] }}</div> }
            </div>
          }
        </ng-template>

      </td></tr></tbody>
    </table>
  `,
  styles: `
    :host { display: block; }
    .ddoc { width: 100%; border-collapse: collapse; background: #fff; color: #000; font: 12px/1.4 Helvetica, Arial, sans-serif;
      border: 1px solid var(--line); border-radius: 10px; box-shadow: var(--shadow); }
    .ddoc > thead > tr > td, .ddoc > tbody > tr > td { padding: 14px 18px; }
    .ddoc > tbody > tr > td { padding-top: 0; }
    .dh { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; }
    .dh img { width: 104px; height: 104px; object-fit: contain; }
    .co { display: grid; justify-items: end; text-align: right; font-size: 11px; max-width: 420px; }
    .co .name { font-size: 14px; letter-spacing: .12em; margin-bottom: 4px; }
    .rule { height: 2px; background: #967d55; margin: 8px 0 4px; }
    .qline { text-align: right; font-size: 11px; margin-bottom: 8px; }
    p { margin: 0 0 4px; }
    .b { font-weight: 700; }
    .cover { break-after: page; page-break-after: always; font-size: 12.5px; padding: 10px 0 30px; }
    .cover .dear { margin: 34px 0 12px; }
    .cover p:not(.b) { margin-bottom: 12px; }
    .cover .sub { padding-left: 56px; margin-bottom: 4px !important; }
    .cover .for { margin-top: 16px; }
    .cover .sig { margin-top: 56px; }
    .secbar { margin: 14px 0 6px; padding: 5px 8px; background: #b8cce4; font-size: 13px; }
    .win { margin: 0 0 14px; break-inside: avoid; page-break-inside: avoid; }
    table.grid { width: 100%; border-collapse: collapse; }
    table.grid + table.grid { margin-top: -1px; }
    .grid th, .grid td { border: 1px solid #5a5a5a; padding: 3px 5px; text-align: left; vertical-align: middle; font-size: 11.5px; }
    .grid th { background: #dbe5f1; font-weight: 700; }
    .grid th.subh { background: #b8cce4; }
    .grid .r { text-align: right; }
    .grid td.top { vertical-align: top; }
    .grid .hl { background: #fff3cd; color: #8a4b00; font-weight: 700; }
    .wrow { display: grid; grid-template-columns: 47% 53%; margin-top: -1px; }
    .wpic { border: 1px solid #5a5a5a; border-right: 0; padding: 8px; display: grid; gap: 6px; align-content: start; }
    .wpic .cap { text-align: center; font-size: 11px; }
    .wdata { display: grid; align-content: start; }
    .terms { break-before: page; page-break-before: always; font-size: 11.5px; padding-top: 6px; }
    .terms h4 { font-size: 13px; text-decoration: underline; margin: 10px 0 8px; }
    .li { display: grid; grid-template-columns: 26px 1fr; margin-bottom: 4px; }
    .li > span { text-align: right; padding-right: 6px; }
    .li.sub { grid-template-columns: 58px 1fr; }
    .li.sub > span { padding-left: 34px; text-align: left; }
    .bank { margin: 6px 0 10px 26px; }
    .bank div { display: grid; grid-template-columns: 110px 1fr; }
    .accept { margin-top: 16px; }
    .signs { display: flex; justify-content: space-between; margin-top: 56px; font-size: 12.5px; }
    @media (max-width: 760px) { .wrow { grid-template-columns: 1fr; } .wpic { border-right: 1px solid #5a5a5a; border-bottom: 0; } }
    @media print {
      .ddoc { border: 0; box-shadow: none; border-radius: 0; }
      .ddoc > thead > tr > td, .ddoc > tbody > tr > td { padding-left: 0; padding-right: 0; }
      .ddoc > thead { display: table-header-group; }
      .wrow { grid-template-columns: 47% 53%; }
    }
  `,
})
export class QuoteDesignDoc {
  private readonly store = inject(WindowQuoteStore);
  readonly doc = input.required<QuoteDocData>();

  protected readonly logo = computed(() => {
    const b = this.doc().brand;
    return b ? brandLogoUrl(b.id, b.logoUpdatedAt, API_BASE) : null;
  });
  protected readonly date = computed(() => dmy(this.doc().date, '-'));
  protected readonly words = computed(() => rupeesInWords(this.doc().totals.grandTotal));
  protected readonly letter = computed(() => numberedList(this.doc().options.letter));
  protected readonly termsList = computed(() => numberedList(this.doc().options.termsDesign));
  protected readonly prereq = computed(() => numberedList(this.doc().options.prerequisites));
  /** The bank details follow the term about whose name to pay in; otherwise they come after the terms (-1). */
  protected readonly bankAfter = computed(() => this.termsList().findIndex((t) => /in the name of/i.test(t.text)));
  protected readonly bank = computed(() => {
    const o = this.doc().options;
    return ([['Account Name', o.bankAccountName], ['A/C No.', o.bankAccountNo], ['Bank Name', o.bankName], ['Branch', o.bankBranch], ['IFSC Code', o.bankIfsc]] as [string, string][])
      .filter((r) => r[1]?.trim());
  });

  protected readonly blocks = computed<Block[]>(() => {
    const cat = this.store.catalog();
    return this.doc().lines.map(({ line, result }) => {
      if (line.kind !== 'DESIGN' || !line.design) return { kind: line.kind, line, result };
      const d: Design = line.design, spec = specOf(cat, d);
      const profile = [`Profile Color : ${spec.color}`, `Type : ${spec.type}`, ...(spec.openings ? [`Openings : ${spec.openings}`] : []),
        ...(spec.channels ? [`Sliding : ${spec.channels}`] : []), ...(spec.extras ? [`Extras : ${spec.extras}`] : []), ...bullets(line.description)];
      return { kind: 'DESIGN', line, result, spec, shutters: shutterText(d), profile, accessories: bullets(line.accessories) };
    });
  });

  protected f2(v: number): string {
    return n2(v);
  }

  protected perSqft(b: Block): number {
    const r = b.result!;
    return r.unit === 'SQFT' ? r.rate : r.areaSqft ? r.unitPrice / r.areaSqft : 0;
  }

  protected points(l: QuoteLine): string[] {
    return bullets(l.description);
  }

  protected qtyText(r: LineResult): string {
    return r.unit === 'LUMPSUM' ? 'Lump sum' : `${num(r.qty ?? 0)} ${r.unit === 'QTY' ? '' : UNIT_LABELS[r.unit]}`;
  }
}
