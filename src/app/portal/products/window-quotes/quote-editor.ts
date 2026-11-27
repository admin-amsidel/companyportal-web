/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TextareaModule } from 'primeng/textarea';
import { apiProblem } from '../../portal.models';
import { MoneyPipe } from './format';
import { Customer, DiscountType, GstMode, LinePricing, LineUnit, QuoteFormat, QuoteLine, QuoteOptions } from './models';
import { QuoteDrawing } from './quote-drawing';
import { num, rupeesInWords, sizeSqft, UNIT_LABELS } from './quote-math';
import { WindowQuoteService } from './window-quote.service';
import { WindowQuoteStore } from './window-quote.store';

/**
 * The quotation being made: its format, the client, the lines in order (designs from the configurator, items typed in
 * and section headings), the printed texts and bank details, and the totals with transport, discount and GST.
 */
@Component({
  selector: 'app-quote-editor',
  imports: [FormsModule, ButtonModule, CheckboxModule, InputNumberModule, InputTextModule, MessageModule, SelectModule, SelectButtonModule,
    TextareaModule, MoneyPipe, QuoteDrawing],
  template: `
    <div class="ed">
      <div class="col">
        <section class="p-card">
          <h2>Format</h2>
          <p-selectbutton [options]="formats" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabel="Quotation format"
                          [ngModel]="store.format()" (ngModelChange)="store.format.set($event)" />
          <p class="hint">{{ store.format() === 'TABLE' ? 'A bordered particulars table: section headings, items with their points, quantity, rate and total.' :
            'A cover letter, then a block per door or window with its drawings and computed values, then the terms and pre-requisites.' }}</p>
        </section>

        <section class="p-card">
          <h2>Client &amp; quotation</h2>
          <div class="grid">
            <div class="pf"><label for="wq-cn">Client name <span class="req">*</span></label>
              <input pInputText id="wq-cn" maxlength="150" placeholder="Mr. / Ms." [ngModel]="store.customer().customerName" (ngModelChange)="cust('customerName', $event)" /></div>
            <div class="pf"><label for="wq-cp">Phone</label>
              <input pInputText id="wq-cp" type="tel" maxlength="30" [ngModel]="store.customer().customerPhone" (ngModelChange)="cust('customerPhone', $event)" /></div>
            <div class="pf"><label for="wq-ce">Email</label>
              <input pInputText id="wq-ce" type="email" maxlength="150" [ngModel]="store.customer().customerEmail" (ngModelChange)="cust('customerEmail', $event)" /></div>
            <div class="pf wide"><label for="wq-ca">Client address</label>
              <input pInputText id="wq-ca" maxlength="500" [ngModel]="store.customer().siteAddress" (ngModelChange)="cust('siteAddress', $event)" /></div>
            <div class="pf"><label for="wq-pl">Place</label>
              <input pInputText id="wq-pl" maxlength="100" [ngModel]="o().place" (ngModelChange)="opt({ place: $event })" /></div>
            <div class="pf"><label for="wq-pj">Project <span class="opt">(defaults to the client)</span></label>
              <input pInputText id="wq-pj" maxlength="150" [ngModel]="o().project" (ngModelChange)="opt({ project: $event })" /></div>
          </div>
        </section>

        <section class="p-card">
          <h2>Lines <small>{{ store.pricedCount() }} priced</small></h2>
          @for (p of store.priced(); track $index; let i = $index) {
            @let l = p.line;
            <div class="line" [class.sec]="l.kind === 'SECTION'">
              <div class="lh">
                <b>{{ l.kind === 'SECTION' ? 'Section heading' : l.kind === 'DESIGN' ? (l.code || l.design?.label) : 'Item ' + sl()[i] }}</b>
                @if (p.result) { <span class="lt">{{ p.result.total | money: store.currency() : 2 }}</span> }
                <span class="ctl">
                  <p-button icon="pi pi-arrow-up" [text]="true" [rounded]="true" size="small" ariaLabel="Move up" [disabled]="i === 0" (onClick)="store.move(i, -1)" />
                  <p-button icon="pi pi-arrow-down" [text]="true" [rounded]="true" size="small" ariaLabel="Move down" [disabled]="i === store.lines().length - 1" (onClick)="store.move(i, 1)" />
                  @if (l.kind === 'DESIGN') {
                    <p-button icon="pi pi-pencil" [text]="true" [rounded]="true" size="small" ariaLabel="Change the design and costing" (onClick)="editDesign(i)" />
                    <p-button icon="pi pi-copy" [text]="true" [rounded]="true" size="small" ariaLabel="Duplicate" (onClick)="duplicate(i)" />
                  }
                  <p-button icon="pi pi-trash" [text]="true" [rounded]="true" size="small" severity="danger" ariaLabel="Remove" (onClick)="store.remove(i)" />
                </span>
              </div>

              @switch (l.kind) {
                @case ('SECTION') {
                  <input pInputText maxlength="300" aria-label="Section heading" placeholder="e.g. Ground floor / Bedroom-1" [ngModel]="l.title" (ngModelChange)="store.patch(i, { title: $event })" />
                }
                @case ('ITEM') {
                  <div class="ig">
                    <div class="pf it"><label [for]="'wq-it' + i">Item</label>
                      <input pInputText [id]="'wq-it' + i" maxlength="300" placeholder="Item name" [ngModel]="l.title" (ngModelChange)="store.patch(i, { title: $event })" /></div>
                    <div class="pf"><label [for]="'wq-un' + i">Counted in</label>
                      <p-select [inputId]="'wq-un' + i" [options]="units" optionLabel="label" optionValue="value" appendTo="body" [ngModel]="l.unit ?? 'NOS'" (ngModelChange)="setUnit(i, $event)" /></div>
                    @if (l.unit === 'SQFT') {
                      <div class="pf"><label [for]="'wq-sz' + i">Size <span class="opt">(optional)</span></label>
                        <input pInputText [id]="'wq-sz' + i" maxlength="60" placeholder="7 x 6.7 ft or 1200 x 1500 mm" [ngModel]="l.size" (ngModelChange)="setSize(i, $event, l.nos)" /></div>
                      <div class="pf sm"><label [for]="'wq-no' + i">Nos</label>
                        <p-inputnumber [inputId]="'wq-no' + i" [min]="1" [ngModel]="l.nos" (ngModelChange)="setSize(i, l.size, $event)" placeholder="1" /></div>
                    }
                    @if (l.unit !== 'LUMPSUM') {
                      <div class="pf sm"><label [for]="'wq-q' + i">{{ unitLabel(l.unit) }}</label>
                        <p-inputnumber [inputId]="'wq-q' + i" [min]="0" [maxFractionDigits]="3" [ngModel]="l.qty" (ngModelChange)="store.patch(i, { qty: $event })" /></div>
                    }
                    <div class="pf sm"><label [for]="'wq-r' + i">{{ l.unit === 'LUMPSUM' ? 'Amount' : 'Rate' }}</label>
                      <p-inputnumber [inputId]="'wq-r' + i" [min]="0" [maxFractionDigits]="2" [ngModel]="l.rate" (ngModelChange)="store.patch(i, { rate: $event ?? 0 })" /></div>
                  </div>
                  <div class="pf"><label [for]="'wq-d' + i">Description <span class="opt">(one point per line, printed with *)</span></label>
                    <textarea pTextarea [id]="'wq-d' + i" rows="2" maxlength="3000" [autoResize]="true" [ngModel]="l.description" (ngModelChange)="store.patch(i, { description: $event })"></textarea></div>
                }
                @case ('DESIGN') {
                  <div class="dg">
                    <button type="button" class="thumb" (click)="editDesign(i)" [attr.aria-label]="'Change ' + l.design?.label">
                      <app-quote-drawing [design]="l.design!" [labels]="false" style="--max-h: 110px" />
                    </button>
                    <div class="ig">
                      <div class="pf sm"><label [for]="'wq-cd' + i">Code</label>
                        <input pInputText [id]="'wq-cd' + i" maxlength="20" [placeholder]="l.design?.label ?? ''" [ngModel]="l.code" (ngModelChange)="store.patch(i, { code: $event })" /></div>
                      <div class="pf"><label [for]="'wq-lb' + i">Name</label>
                        <input pInputText [id]="'wq-lb' + i" maxlength="60" [ngModel]="l.design?.label" (ngModelChange)="setDesign(i, { label: $event })" /></div>
                      <div class="pf"><label [for]="'wq-lo' + i">Location</label>
                        <input pInputText [id]="'wq-lo' + i" maxlength="100" placeholder="e.g. Ground floor" [ngModel]="l.location" (ngModelChange)="store.patch(i, { location: $event })" /></div>
                      <div class="pf"><label [for]="'wq-pr' + i">Priced</label>
                        <p-select [inputId]="'wq-pr' + i" [options]="pricings" optionLabel="label" optionValue="value" appendTo="body" [ngModel]="l.pricing ?? 'COSTING'" (ngModelChange)="store.patch(i, { pricing: $event })" /></div>
                      @if (l.pricing === 'SQFT') {
                        <div class="pf sm"><label [for]="'wq-ps' + i">Rate / sq ft</label>
                          <p-inputnumber [inputId]="'wq-ps' + i" [min]="0" [maxFractionDigits]="2" [ngModel]="l.ratePerSqft" (ngModelChange)="store.patch(i, { ratePerSqft: $event ?? 0 })" /></div>
                      }
                      <div class="pf sm"><label [for]="'wq-dq' + i">Quantity</label>
                        <p-inputnumber [inputId]="'wq-dq' + i" [min]="1" [max]="999" [ngModel]="l.design?.quantity" (ngModelChange)="setDesign(i, { quantity: $event || 1 })" /></div>
                    </div>
                  </div>
                  @if (p.result) {
                    <p class="calc">{{ l.design?.width }} × {{ l.design?.height }} mm · {{ p.result.areaSqft }} sq ft a piece ·
                      unit {{ p.result.unitPrice | money: store.currency() : 2 }}@if (l.costLines?.length) { · <span class="edited">costing edited</span> }</p>
                  }
                  <details>
                    <summary>Profile details, accessories &amp; remarks</summary>
                    <div class="grid">
                      <div class="pf"><label [for]="'wq-pd' + i">Profile details <span class="opt">(one per line)</span></label>
                        <textarea pTextarea [id]="'wq-pd' + i" rows="3" maxlength="3000" [ngModel]="l.description" (ngModelChange)="store.patch(i, { description: $event })"></textarea></div>
                      <div class="pf"><label [for]="'wq-ac' + i">Accessories <span class="opt">(one per line)</span></label>
                        <textarea pTextarea [id]="'wq-ac' + i" rows="3" maxlength="1500" placeholder="Handle colour : White" [ngModel]="l.accessories" (ngModelChange)="store.patch(i, { accessories: $event })"></textarea></div>
                      <div class="pf wide"><label [for]="'wq-rm' + i">Remarks</label>
                        <input pInputText [id]="'wq-rm' + i" maxlength="300" [ngModel]="l.remarks" (ngModelChange)="store.patch(i, { remarks: $event })" /></div>
                    </div>
                  </details>
                }
              }
            </div>
          } @empty { <p class="p-empty">No lines yet. Design a door or window, or add an item.</p> }
          <div class="p-actions">
            <p-button label="Design a door / window" icon="pi pi-objects-column" (onClick)="newDesign.emit()" />
            <p-button label="Add item" icon="pi pi-plus" severity="secondary" [outlined]="true" (onClick)="addItem()" />
            <p-button label="Add section heading" icon="pi pi-bars" severity="secondary" [outlined]="true" (onClick)="addSection()" />
          </div>
        </section>

        <section class="p-card">
          <h2>Printed texts</h2>
          @if (store.format() === 'TABLE') {
            <div class="pf"><label for="wq-tt">Terms &amp; conditions <span class="opt">(one per line, printed with *)</span></label>
              <textarea pTextarea id="wq-tt" rows="7" maxlength="6000" [ngModel]="o().termsTable" (ngModelChange)="opt({ termsTable: $event })"></textarea></div>
            <label class="check"><p-checkbox [binary]="true" inputId="wq-rl" [ngModel]="o().roundLines" (ngModelChange)="opt({ roundLines: $event })" /> Round line totals to whole rupees</label>
          } @else {
            <label class="check"><p-checkbox [binary]="true" inputId="wq-cl" [ngModel]="o().coverLetter" (ngModelChange)="opt({ coverLetter: $event })" /> Cover letter as page 1</label>
            @if (o().coverLetter) {
              <div class="pf"><label for="wq-lt">Cover letter <span class="opt">(each line a paragraph; "a." / "b." lines are indented)</span></label>
                <textarea pTextarea id="wq-lt" rows="7" maxlength="4000" [ngModel]="o().letter" (ngModelChange)="opt({ letter: $event })"></textarea></div>
            }
            <div class="pf"><label for="wq-td">Terms &amp; conditions <span class="opt">(numbered; "a." / "b." are sub-points; the bank details follow the line with "in the name of")</span></label>
              <textarea pTextarea id="wq-td" rows="9" maxlength="6000" [ngModel]="o().termsDesign" (ngModelChange)="opt({ termsDesign: $event })"></textarea></div>
            <div class="pf"><label for="wq-pq">Pre-requisites for installation</label>
              <textarea pTextarea id="wq-pq" rows="7" maxlength="6000" [ngModel]="o().prerequisites" (ngModelChange)="opt({ prerequisites: $event })"></textarea></div>
            <label class="check"><p-checkbox [binary]="true" inputId="wq-rl2" [ngModel]="o().roundLines" (ngModelChange)="opt({ roundLines: $event })" /> Round line totals to whole rupees</label>
          }
          <h3>Bank details <small>(leave empty to leave them out)</small></h3>
          <div class="grid">
            <div class="pf"><label for="wq-bn">Account name</label><input pInputText id="wq-bn" maxlength="150" [ngModel]="o().bankAccountName" (ngModelChange)="opt({ bankAccountName: $event })" /></div>
            <div class="pf"><label for="wq-ba">A/C no.</label><input pInputText id="wq-ba" maxlength="40" inputmode="numeric" [ngModel]="o().bankAccountNo" (ngModelChange)="opt({ bankAccountNo: $event })" /></div>
            <div class="pf"><label for="wq-bb">Bank</label><input pInputText id="wq-bb" maxlength="100" [ngModel]="o().bankName" (ngModelChange)="opt({ bankName: $event })" /></div>
            <div class="pf"><label for="wq-br">Branch</label><input pInputText id="wq-br" maxlength="100" [ngModel]="o().bankBranch" (ngModelChange)="opt({ bankBranch: $event })" /></div>
            <div class="pf"><label for="wq-bi">IFSC</label><input pInputText id="wq-bi" maxlength="20" [ngModel]="o().bankIfsc" (ngModelChange)="opt({ bankIfsc: $event })" /></div>
            <div class="pf"><label for="wq-wb">Website <span class="opt">(on the letterhead)</span></label><input pInputText id="wq-wb" maxlength="150" [ngModel]="o().website" (ngModelChange)="opt({ website: $event })" /></div>
          </div>
          <p class="hint">A new quotation starts with the texts of the brand's latest saved quotation.</p>
        </section>
      </div>

      <aside class="side">
        <section class="p-card sum">
          <h2>Summary</h2>
          @let t = store.totals();
          @if (store.format() === 'DESIGN') { <div class="row"><span>Windows</span><span>{{ t.pieces }} Pcs · {{ t.areaSqft }} Sq.Ft.</span></div> }
          <div class="row"><span>Subtotal</span><span>{{ t.subtotal | money: store.currency() : 2 }}</span></div>
          <div class="pf"><label for="wq-tr">Transportation cost</label>
            <p-inputnumber inputId="wq-tr" [min]="0" [maxFractionDigits]="2" [ngModel]="store.transport()" (ngModelChange)="store.transport.set($event ?? 0)" /></div>
          <div class="pf"><label for="wq-dv">Discount <span class="opt">(at most half the subtotal)</span></label>
            <div class="inl">
              <p-inputnumber inputId="wq-dv" [min]="0" [maxFractionDigits]="2" [ngModel]="store.discountValue()" (ngModelChange)="store.discountValue.set($event ?? 0)" />
              <p-select [options]="discountTypes" optionLabel="label" optionValue="value" appendTo="body" ariaLabel="Discount in" [ngModel]="store.discountType()" (ngModelChange)="store.discountType.set($event)" />
            </div></div>
          <div class="row"><span>Discount</span><span>− {{ t.discount | money: store.currency() : 2 }}</span></div>
          <div class="pf"><label for="wq-gm">GST</label>
            <p-select inputId="wq-gm" [options]="gstModes" optionLabel="label" optionValue="value" appendTo="body" [ngModel]="store.gstMode()" (ngModelChange)="store.gstMode.set($event)" /></div>
          @if (store.gstMode() === 'ADD') {
            <div class="pf"><label for="wq-gp">GST %</label>
              <p-inputnumber inputId="wq-gp" [min]="0" [max]="40" [maxFractionDigits]="2" [ngModel]="store.gstPct()" (ngModelChange)="store.gstPct.set($event ?? 0)" /></div>
            <label class="check"><p-checkbox [binary]="true" inputId="wq-sp" [ngModel]="o().gstSplit" (ngModelChange)="opt({ gstSplit: $event })" /> Show as CGST + SGST</label>
            <div class="row"><span>{{ o().gstSplit ? 'CGST ' + store.gstPct() / 2 + '% + SGST ' + store.gstPct() / 2 + '%' : 'GST ' + store.gstPct() + '%' }}</span><span>{{ t.gst | money: store.currency() : 2 }}</span></div>
          }
          <div class="grand"><span>Total</span><b>{{ t.grandTotal | money: store.currency() : 2 }}</b>@if (t.grandTotal > 0) { <small>{{ words(t.grandTotal) }}</small> }</div>
          @if (error()) { <p-message severity="error" size="small">{{ error() }}</p-message> }
          <p-button label="Save quotation" icon="pi pi-save" styleClass="w-full" [loading]="saving()" (onClick)="save()"
                    [disabled]="!store.pricedCount() || !store.customer().customerName.trim() || !store.brand()" />
          @if (!store.brand()) { <p class="hint">Choose the brand at the top first.</p> }
          @else if (!store.customer().customerName.trim()) { <p class="hint">Type the client's name to save.</p> }
          <p class="hint">Saving gives the quotation its number; then print it or save it as PDF in either format.</p>
        </section>
      </aside>
    </div>
  `,
  styles: `
    h2 { font-size: 1.1rem; margin: 0 0 14px; }
    h2 small, h3 small { font-weight: 400; color: var(--muted); font-size: .8rem; margin-left: 6px; }
    h3 { font-size: .95rem; margin: 20px 0 10px; }
    .ed { display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 20px; align-items: start; }
    .col { display: grid; gap: 20px; min-width: 0; }
    .col > .p-card + .p-card { margin-top: 0; }
    .side { position: sticky; top: 16px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px 14px; }
    .wide { grid-column: 1 / -1; }
    .req { color: #b3261e; }
    .hint { font-size: .78rem; color: var(--muted); margin: 8px 0 0; }
    .line { border: 1px solid var(--line); border-radius: 12px; padding: 12px; margin-bottom: 10px; background: var(--accent-softer); display: grid; gap: 10px; }
    .line.sec { background: transparent; border-style: dashed; }
    .lh { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
    .lh b { color: var(--brand-deep); font-size: .9rem; }
    .lt { margin-left: auto; font-weight: 700; font-variant-numeric: tabular-nums; }
    .ctl { display: flex; }
    .ig { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; align-items: end; }
    .ig .it { grid-column: span 2; }
    :host ::ng-deep .ig .p-inputnumber, :host ::ng-deep .ig .p-inputnumber-input, :host ::ng-deep .ig .p-select { width: 100%; }
    :host ::ng-deep .side .p-inputnumber, :host ::ng-deep .side .p-inputnumber-input, :host ::ng-deep .side .p-select { width: 100%; }
    .dg { display: grid; grid-template-columns: 150px minmax(0, 1fr); gap: 12px; align-items: start; }
    .thumb { border: 1px solid var(--line); border-radius: 10px; background: #fff; padding: 6px; cursor: pointer; }
    .thumb:focus-visible { outline: 2px solid var(--brass); }
    .calc { margin: 0; font-size: .8rem; color: var(--muted); }
    .edited { padding: 1px 8px; border-radius: 10px; background: var(--accent-soft); color: var(--brand-deep); }
    details summary { cursor: pointer; font-size: .84rem; color: var(--muted); margin-bottom: 8px; }
    .check { margin-top: 12px; }
    .sum { display: grid; gap: 10px; }
    .sum .row { display: flex; justify-content: space-between; gap: 8px; padding: 4px 0; border-bottom: 1px dashed var(--line); font-size: .9rem; }
    .sum .row span:last-child { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .inl { display: grid; grid-template-columns: minmax(0, 1fr) 84px; gap: 8px; }
    .grand { display: grid; gap: 2px; padding-top: 8px; }
    .grand span { font-size: .85rem; color: var(--muted); }
    .grand b { font-size: 1.9rem; line-height: 1.1; color: var(--brand-deep); font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
    .grand small { font-size: .78rem; color: var(--muted); }
    @media (max-width: 1100px) { .ed { grid-template-columns: minmax(0, 1fr); } .side { position: static; } }
    @media (max-width: 560px) { .dg { grid-template-columns: minmax(0, 1fr); } .thumb { max-width: 200px; } .ig .it { grid-column: 1 / -1; } }
  `,
})
export class QuoteEditor {
  protected readonly store = inject(WindowQuoteStore);
  private readonly api = inject(WindowQuoteService);
  readonly newDesign = output<void>();
  readonly editItem = output<void>();
  readonly saved = output<void>();

  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly o = this.store.options;

  protected readonly formats: { label: string; value: QuoteFormat }[] = [{ label: 'Table format', value: 'TABLE' }, { label: 'Design layout', value: 'DESIGN' }];
  protected readonly units = (Object.keys(UNIT_LABELS) as LineUnit[]).map((u) => ({ label: UNIT_LABELS[u], value: u }));
  protected readonly pricings: { label: string; value: LinePricing }[] = [{ label: 'By costing', value: 'COSTING' }, { label: 'Rate per sq ft', value: 'SQFT' }];
  protected readonly discountTypes: { label: string; value: DiscountType }[] = [{ label: '%', value: 'PCT' }, { label: '₹', value: 'AMT' }];
  protected readonly gstModes: { label: string; value: GstMode }[] = [{ label: 'Add GST on the total', value: 'ADD' }, { label: 'Rates include all taxes', value: 'INCL' }];

  /** The serial number of each priced line (headings have none). */
  protected readonly sl = computed(() => {
    let k = 0;
    return this.store.lines().map((l) => (l.kind === 'SECTION' ? 0 : ++k));
  });

  protected words = rupeesInWords;

  protected unitLabel(u: LineUnit | null | undefined): string {
    return UNIT_LABELS[u ?? 'NOS'];
  }

  protected cust(k: keyof Customer, v: string): void {
    this.store.customer.update((c) => ({ ...c, [k]: v ?? '' }));
  }

  protected opt(p: Partial<QuoteOptions>): void {
    this.store.setOptions(p);
  }

  protected addItem(): void {
    this.store.add({ kind: 'ITEM', title: '', description: '', unit: 'NOS', qty: 1, rate: 0, nos: null, size: null });
  }

  protected addSection(): void {
    this.store.add({ kind: 'SECTION', title: '' });
  }

  protected setUnit(i: number, unit: LineUnit): void {
    const l = this.store.lines()[i];
    const p: Partial<QuoteLine> = { unit };
    if (unit === 'LUMPSUM') p.qty = null;
    else if (l.qty == null) p.qty = 1;
    if (unit === 'SQFT') {
      const q = sizeSqft(l.size, l.nos);
      if (q != null) p.qty = q;
    }
    this.store.patch(i, p);
  }

  /** A readable size gives the sq ft: width × height × nos. */
  protected setSize(i: number, size: string | null | undefined, nos: number | null | undefined): void {
    const p: Partial<QuoteLine> = { size: size ?? null, nos: nos ?? null };
    const q = sizeSqft(size, nos);
    if (q != null) p.qty = q;
    this.store.patch(i, p);
  }

  protected setDesign(i: number, p: { label?: string; quantity?: number }): void {
    const l = this.store.lines()[i];
    if (l.design) this.store.patch(i, { design: { ...l.design, ...p } });
  }

  protected editDesign(i: number): void {
    this.store.editingIndex.set(i);
    this.editItem.emit();
  }

  protected duplicate(i: number): void {
    const l = structuredClone(this.store.lines()[i]);
    const n = this.store.lines().filter((x) => x.kind === 'DESIGN').length + 1;
    if (l.design) l.design.label = `${l.design.productType === 'WINDOW' ? 'W' : 'D'}${n}`;
    l.code = null;
    this.store.lines.update((list) => [...list.slice(0, i + 1), l, ...list.slice(i + 1)]);
  }

  protected save(): void {
    this.saving.set(true);
    this.error.set('');
    const s = this.store;
    this.api.create({
      ...s.customer(), brandId: s.brand()?.id ?? null, format: s.format(), lines: s.lines(), transport: s.transport(),
      discountValue: s.discountValue(), discountType: s.discountType(), gstMode: s.gstMode(), gstPct: s.gstPct(), options: s.options(),
    }).subscribe({
      next: (q) => {
        this.saving.set(false);
        s.reset();
        s.saved.set(q);
        this.saved.emit();
      },
      error: (e) => {
        this.saving.set(false);
        this.error.set(apiProblem(e).message);
      },
    });
  }

  protected n = num;
}
