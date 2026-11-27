/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { MoneyPipe } from './format';
import { BomLine, Design, Fill, LinePricing, OPENING_LABELS, OpeningType, Panel, ProductType, QuoteLine } from './models';
import { designFromPreset, evenSplit, Preset, PRESETS } from './presets';
import { calculatePrice, onTrack, panelAt, rowSlides, trackOf } from './pricing-engine';
import { costing, lineResult } from './quote-math';
import { QuoteDrawing } from './quote-drawing';
import { WindowQuoteStore } from './window-quote.store';

/** The units a cost line can be counted in. */
const COST_UNITS = ['m', 'rft', 'sqm', 'sqft', 'nos', 'set', 'pcs', 'lot', 'kg'];

/** Quantity conversions between units of the same kind (1 m = 3.28084 ft, 1 m² = 10.7639 ft²). */
const UNIT_FACTOR: Record<string, number> = {
  'm>rft': 3.28084, 'rft>m': 0.3048, 'sqm>sqft': 10.7639, 'sqft>sqm': 0.092903,
};

/** What the costing depends on: everything but the label and the quantity. */
function designKey(d: Design): string {
  const { label: _l, quantity: _q, ...rest } = d;
  return JSON.stringify(rest);
}

type Arrangement = 'alternate' | 'each' | 'centreFront' | 'centreBack';

/** Design one door, window or frame: pick a layout, set the specification and panels, see the drawings and the price. */
@Component({
  selector: 'app-quote-configurator',
  imports: [DecimalPipe, FormsModule, ButtonModule, CheckboxModule, InputNumberModule, InputTextModule, MessageModule, SelectModule,
    SelectButtonModule, MoneyPipe, QuoteDrawing],
  template: `
    @if (store.catalog(); as cat) {
      <section class="p-card">
        <h2>1 · Pick a layout</h2>
        <div class="presets" role="list">
          @for (p of presetDesigns(); track p.preset.id) {
            <button type="button" role="listitem" class="preset" [class.on]="activePreset() === p.preset.id" [attr.aria-pressed]="activePreset() === p.preset.id"
                    (click)="applyPreset(p.preset)">
              <app-quote-drawing [design]="p.design" [labels]="false" style="--max-h: 84px" />
              <span>{{ p.preset.name }}</span>
            </button>
          }
        </div>
      </section>

      <div class="workspace">
        <section class="p-card spec">
          <h2>2 · Specification</h2>
          <div class="fields">
            <div class="pf span2"><label for="wq-label">Item label</label>
              <input pInputText id="wq-label" maxlength="60" [ngModel]="d().label" (ngModelChange)="set({ label: $event })" /></div>
            <div class="pf span2"><label for="wq-type">Product</label>
              <p-selectbutton inputId="wq-type" [options]="productTypes" optionLabel="label" optionValue="value" [allowEmpty]="false"
                              [ngModel]="d().productType" (ngModelChange)="setProductType($event)" ariaLabel="Product" /></div>
            <div class="pf"><label for="wq-mat">Material</label>
              <p-select inputId="wq-mat" [options]="cat.materials" optionLabel="name" optionValue="code" appendTo="body"
                        [ngModel]="d().material" (ngModelChange)="setMaterial($event)" /></div>
            <div class="pf"><label for="wq-series">Profile series</label>
              <p-select inputId="wq-series" [options]="seriesOptions()" optionLabel="label" optionValue="value" appendTo="body"
                        [ngModel]="d().series" (ngModelChange)="set({ series: $event })" /></div>
            <div class="pf"><label for="wq-color">Colour / finish</label>
              <p-select inputId="wq-color" [options]="colorOptions()" optionLabel="label" optionValue="value" appendTo="body"
                        [ngModel]="d().color" (ngModelChange)="set({ color: $event })">
                <ng-template #item let-c><span class="swatch" [style.background]="c.hex"></span>{{ c.label }}</ng-template>
              </p-select></div>
            @if (d().productType !== 'FRAME') {
              <div class="pf"><label for="wq-glass">Glass</label>
                <p-select inputId="wq-glass" [options]="cat.glass" optionLabel="name" optionValue="code" appendTo="body"
                          [ngModel]="d().glass" (ngModelChange)="set({ glass: $event })" /></div>
            }
            <div class="pf"><label for="wq-w">Width (mm)</label>
              <p-inputnumber inputId="wq-w" [min]="200" [max]="12000" [step]="10" [showButtons]="true" [useGrouping]="false"
                             [ngModel]="d().width" (ngModelChange)="setWidth($event)" [ngModelOptions]="{ updateOn: 'blur' }" /></div>
            <div class="pf"><label for="wq-h">Height (mm)</label>
              <p-inputnumber inputId="wq-h" [min]="200" [max]="6000" [step]="10" [showButtons]="true" [useGrouping]="false"
                             [ngModel]="d().height" (ngModelChange)="setHeight($event)" [ngModelOptions]="{ updateOn: 'blur' }" /></div>
          </div>

          @if (d().productType !== 'FRAME') {
            <h3>Divisions</h3>
            <div class="fields">
              <div class="pf"><label for="wq-cols">Columns</label>
                <p-inputnumber inputId="wq-cols" [min]="1" [max]="6" [showButtons]="true" [ngModel]="d().columns.length" (ngModelChange)="setCount('columns', $event)" /></div>
              <div class="pf"><label for="wq-rows">Rows</label>
                <p-inputnumber inputId="wq-rows" [min]="1" [max]="4" [showButtons]="true" [ngModel]="d().rows.length" (ngModelChange)="setCount('rows', $event)" /></div>
            </div>
            @if (d().columns.length > 1) {
              <div class="sizes"><span class="pf-label">Column widths, left to right (mm)</span>
                <div class="size-row">
                  @for (w of d().columns; track $index) {
                    <p-inputnumber [inputId]="'wq-c' + $index" [ariaLabel]="'Column ' + ($index + 1) + ' width'" [useGrouping]="false" [min]="150"
                                   [ngModel]="w" (ngModelChange)="setPart('columns', $index, $event)" [ngModelOptions]="{ updateOn: 'blur' }" />
                  }
                </div>
              </div>
            }
            @if (d().rows.length > 1) {
              <div class="sizes"><span class="pf-label">Row heights, top to bottom (mm)</span>
                <div class="size-row">
                  @for (h of d().rows; track $index) {
                    <p-inputnumber [inputId]="'wq-r' + $index" [ariaLabel]="'Row ' + ($index + 1) + ' height'" [useGrouping]="false" [min]="150"
                                   [ngModel]="h" (ngModelChange)="setPart('rows', $index, $event)" [ngModelOptions]="{ updateOn: 'blur' }" />
                  }
                </div>
              </div>
            }

            <h3>Panels <small>seen from outside</small></h3>
            <div class="cells" [style.grid-template-columns]="gridCols()" [style.grid-template-rows]="gridRows()">
              @for (cell of cells(); track cell.key) {
                <div class="cell">
                  <p-select size="small" appendTo="body" [options]="openingOptions" optionLabel="label" optionValue="value"
                            [ariaLabel]="'Row ' + (cell.r + 1) + ', column ' + (cell.c + 1) + ' opening'"
                            [ngModel]="cell.panel.opening" (ngModelChange)="setPanel(cell.r, cell.c, { opening: $event })" />
                  <p-select size="small" appendTo="body" [options]="fillOptions" optionLabel="label" optionValue="value"
                            [ariaLabel]="'Row ' + (cell.r + 1) + ', column ' + (cell.c + 1) + ' fill'"
                            [ngModel]="cell.panel.fill" (ngModelChange)="setPanel(cell.r, cell.c, { fill: $event })" />
                  @if (cell.track) {
                    <p-select size="small" appendTo="body" [options]="trackOptions()" optionLabel="label" optionValue="value" styleClass="ch"
                              [ariaLabel]="'Row ' + (cell.r + 1) + ', column ' + (cell.c + 1) + ' sliding channel'"
                              [ngModel]="cell.track" (ngModelChange)="setPanel(cell.r, cell.c, { track: $event })" />
                  }
                </div>
              }
            </div>

            @if (slides()) {
              <h3>Sliding channels <small>1 = front (outside)</small></h3>
              <p-selectbutton [options]="trackCounts" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabel="Sliding channels"
                              [ngModel]="d().tracks ?? 0" (ngModelChange)="setTracks($event)" />
              @if (d().tracks) {
                <div class="arrange" role="group" aria-label="Arrange the panels in the channels">
                  @for (a of arrangements; track a.key) {
                    <p-button [label]="a.label" size="small" severity="secondary" [outlined]="true" (onClick)="arrange(a.key)" />
                  }
                </div>
                <p class="hint">Fixed panels in a sliding row become fixed sashes in a channel. Pick each panel's channel in the grid above.</p>
              } @else {
                <p class="hint">Automatic: sliding sashes alternate on two channels; fixed panels sit between mullions.</p>
              }
            }
          }

          <div class="checks">
            @if (d().productType !== 'FRAME') {
              <label class="check"><p-checkbox [binary]="true" inputId="wq-mesh" [ngModel]="d().mesh" (ngModelChange)="set({ mesh: $event })" /> Mosquito mesh</label>
            }
            <label class="check"><p-checkbox [binary]="true" inputId="wq-inst" [ngModel]="d().installation" (ngModelChange)="set({ installation: $event })" /> Installation</label>
            <div class="pf qty"><label for="wq-qty">Quantity</label>
              <p-inputnumber inputId="wq-qty" [min]="1" [max]="999" [showButtons]="true" [ngModel]="d().quantity" (ngModelChange)="set({ quantity: $event || 1 })" /></div>
          </div>
        </section>

        <section class="p-card views">
          <h2>3 · Drawings <small>{{ d().label }}</small></h2>
          <div class="view-grid">
            <figure><figcaption>Front view (elevation)</figcaption><app-quote-drawing [design]="d()" view="front" /></figure>
            <figure><figcaption>Top view (plan)</figcaption><app-quote-drawing [design]="d()" view="top" style="--max-h: 320px" /></figure>
          </div>

          <div class="pricing">
            <span class="pf-label">Price this item</span>
            <p-selectbutton [options]="pricingOptions" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabel="Pricing"
                            [ngModel]="pricing()" (ngModelChange)="pricing.set($event)" />
            @if (pricing() === 'SQFT') {
              <div class="pf rate"><label for="wq-psf">Rate per sq ft</label>
                <p-inputnumber inputId="wq-psf" [min]="0" [maxFractionDigits]="2" mode="decimal" [ngModel]="ratePerSqft()" (ngModelChange)="ratePerSqft.set($event ?? 0)" /></div>
            }
          </div>

          <div class="tiles" role="group" aria-label="Price">
            <div class="tile"><span>Area</span><b>{{ result().areaSqft | number: '1.2-3' }} sq ft</b><small class="muted">{{ costed().areaSqm | number: '1.2-2' }} m² a piece</small></div>
            <div class="tile"><span>Unit price</span><b>{{ result().unitPrice | money: store.currency() : 2 }}</b>
              <small class="muted">@if (pricing() === 'SQFT') { {{ result().rate | money: store.currency() : 2 }} a sq ft } @else { incl. {{ margin() }}% margin }, before GST</small></div>
            <div class="tile strong"><span>Amount × {{ d().quantity }}</span><b>{{ result().total | money: store.currency() : 2 }}</b></div>
          </div>
          @for (w of costed().warnings; track w) { <p-message severity="warn" size="small" styleClass="page-message">{{ w }}</p-message> }
          @if (stale()) { <p-message severity="warn" size="small" styleClass="page-message">The size or layout changed after the costing was edited. Reset it to calculate again.</p-message> }

          <details class="bom" [open]="!!costLines()">
            <summary>Costing breakdown (internal, not printed) @if (costLines()) { <span class="edited">edited</span> }</summary>
            <div class="bom-scroll">
              <table>
                <thead><tr><th>Item</th><th class="num">Qty</th><th>Unit</th><th class="num">Rate (per unit)</th><th class="num">Amount</th><th><span class="sr-only">Remove</span></th></tr></thead>
                <tbody>
                  @for (l of costed().lines; track $index) {
                    <tr>
                      <td><input pInputText class="cin desc" [attr.aria-label]="'Cost line ' + ($index + 1) + ' item'" [ngModel]="l.description" (ngModelChange)="editCost($index, { description: $event })" /></td>
                      <td class="num"><input pInputText type="number" min="0" step="any" class="cin n" [attr.aria-label]="'Cost line ' + ($index + 1) + ' quantity'"
                                             [ngModel]="l.qty" (ngModelChange)="editCost($index, { qty: +$event || 0 })" /></td>
                      <td><p-select size="small" appendTo="body" styleClass="cu" [options]="unitOptions(l.unit)" [ariaLabel]="'Cost line ' + ($index + 1) + ' unit'"
                                    [ngModel]="l.unit" (ngModelChange)="setCostUnit($index, l, $event)" /></td>
                      <td class="num"><span class="rate"><input pInputText type="number" min="0" step="any" class="cin n" [attr.aria-label]="'Cost line ' + ($index + 1) + ' rate per ' + (l.unit || 'unit')"
                                             [ngModel]="l.rate" (ngModelChange)="editCost($index, { rate: +$event || 0 })" /><small>/ {{ l.unit || 'unit' }}</small></span></td>
                      <td class="num">{{ l.amount | money: store.currency() : 2 }}</td>
                      <td><p-button icon="pi pi-times" [text]="true" [rounded]="true" size="small" severity="danger" [ariaLabel]="'Remove ' + l.description" (onClick)="removeCost($index)" /></td>
                    </tr>
                  }
                  <tr class="sum"><td colspan="4">Cost</td><td class="num">{{ costed().costPerUnit | money: store.currency() : 2 }}</td><td></td></tr>
                  <tr><td colspan="3">Margin</td>
                    <td class="num"><input pInputText type="number" min="0" max="300" step="any" class="cin n" aria-label="Margin percent" [ngModel]="margin()" (ngModelChange)="marginPct.set($event === '' || $event == null ? null : +$event)" /> %</td>
                    <td class="num">{{ costed().marginAmount | money: store.currency() : 2 }}</td><td></td></tr>
                  <tr class="sum"><td colspan="4">Unit price (rounded)</td><td class="num">{{ costed().unitPrice | money: store.currency() : 2 }}</td><td></td></tr>
                </tbody>
              </table>
            </div>
            <div class="bom-acts">
              <p-button label="Add cost line" icon="pi pi-plus" size="small" severity="secondary" [outlined]="true" (onClick)="addCost()" />
              @if (costLines() || marginPct() !== null) { <p-button label="Reset to calculated" icon="pi pi-refresh" size="small" [text]="true" (onClick)="resetCost()" /> }
            </div>
            @if (pricing() === 'SQFT') { <p class="hint">Priced by sq ft: the costing is only for reference (cost {{ costed().costPerUnit | money: store.currency() : 2 }} against {{ result().unitPrice | money: store.currency() : 2 }}).</p> }
          </details>

          <div class="p-actions">
            @if (store.editingIndex() !== null) { <p-button label="Cancel" severity="secondary" [outlined]="true" (onClick)="cancelEdit()" /> }
            <p-button [label]="store.editingIndex() === null ? 'Add to quotation' : 'Update line'" [icon]="store.editingIndex() === null ? 'pi pi-plus' : 'pi pi-check'" (onClick)="addToQuote()" />
          </div>
        </section>
      </div>
    }
  `,
  styles: `
    h2 { font-size: 1.1rem; margin: 0 0 14px; }
    h2 small, h3 small { font-weight: 400; color: var(--muted); font-size: .8rem; margin-left: 6px; }
    h3 { font-size: .78rem; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); margin: 20px 0 10px; }
    .muted { color: var(--muted); }
    .presets { display: flex; gap: 10px; overflow-x: auto; padding: 2px 2px 6px; scroll-snap-type: x proximity; }
    .preset { flex: 0 0 124px; display: grid; gap: 6px; padding: 8px; border: 1px solid var(--line); border-radius: 12px; background: var(--bg);
      cursor: pointer; font: inherit; font-size: .76rem; color: var(--ink); text-align: center; scroll-snap-align: start; transition: border-color .15s, box-shadow .15s; }
    .preset:hover { border-color: var(--accent-line); }
    .preset.on { border-color: var(--brass); box-shadow: 0 0 0 3px var(--accent-soft); background: var(--accent-softer); }
    .preset:focus-visible { outline: 2px solid var(--brass); outline-offset: 2px; }
    .workspace { display: grid; grid-template-columns: minmax(320px, 400px) minmax(0, 1fr); gap: 20px; align-items: start; margin-top: 20px; }
    .workspace > .p-card + .p-card { margin-top: 0; }
    .fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .span2 { grid-column: 1 / -1; }
    :host ::ng-deep .fields .p-inputnumber, :host ::ng-deep .fields .p-select, :host ::ng-deep .fields .p-inputnumber-input { width: 100%; }
    :host ::ng-deep .p-selectbutton { display: flex; flex-wrap: wrap; }
    .swatch { display: inline-block; width: 14px; height: 14px; border-radius: 4px; border: 1px solid var(--line); margin-right: 8px; vertical-align: -2px; }
    .sizes { display: grid; gap: 6px; margin-top: 12px; }
    .size-row { display: flex; flex-wrap: wrap; gap: 6px; }
    :host ::ng-deep .size-row .p-inputnumber-input { width: 84px; }
    .cells { display: grid; gap: 4px; padding: 4px; background: #9aa5ad; border-radius: 10px; min-height: 130px; }
    .cell { display: flex; flex-direction: column; justify-content: center; gap: 4px; padding: 5px; background: #e7f2fa; border-radius: 6px; min-width: 0; }
    :host ::ng-deep .cell .p-select { width: 100%; min-width: 0; }
    :host ::ng-deep .cell .p-select-label { font-size: .72rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .arrange { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 10px; }
    .hint { font-size: .76rem; color: var(--muted); margin: 8px 0 0; }
    :host ::ng-deep .cell .ch .p-select-label { color: var(--brand-deep); font-weight: 600; }
    .checks { display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-end; margin-top: 18px; }
    .qty { margin-left: auto; width: 140px; }
    :host ::ng-deep .qty .p-inputnumber-input { width: 100%; }
    .view-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
    figure { margin: 0; padding: 10px; border: 1px solid var(--line); border-radius: 12px; background: #fff; }
    figcaption { font-size: .7rem; color: var(--muted); text-transform: uppercase; letter-spacing: .08em; margin-bottom: 6px; }
    .tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 10px; margin: 16px 0 10px; }
    .tile { display: grid; gap: 2px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; min-width: 0; }
    .tile span { font-size: .78rem; color: var(--muted); }
    .tile b { font-size: 1.1rem; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
    .tile small { font-size: .74rem; }
    .tile.strong { background: var(--accent-soft); border-color: var(--accent-line); }
    .tile.strong b { color: var(--brand-deep); font-size: 1.3rem; }
    .bom summary { cursor: pointer; color: var(--muted); font-size: .86rem; margin: 6px 0; }
    .bom .edited { margin-left: 6px; padding: 1px 8px; border-radius: 10px; background: var(--accent-soft); color: var(--brand-deep); font-size: .74rem; }
    .bom-scroll { overflow-x: auto; }
    .cin { padding: 4px 6px; font-size: .82rem; }
    .cin.desc { width: 100%; min-width: 160px; }
    .cin.n { width: 88px; text-align: right; }
    :host ::ng-deep .cu { width: 92px; }
    :host ::ng-deep .cu .p-select-label { font-size: .8rem; }
    .rate { display: inline-flex; align-items: center; gap: 4px; }
    .rate small { color: var(--muted); font-size: .72rem; min-width: 34px; text-align: left; }
    .bom-acts { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
    .pricing { display: flex; flex-wrap: wrap; gap: 10px 14px; align-items: flex-end; margin-top: 16px; }
    .pricing .pf-label { width: 100%; font-size: .82rem; font-weight: 600; color: var(--pine); }
    .pricing .rate { width: 170px; }
    :host ::ng-deep .pricing .p-inputnumber-input { width: 100%; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
    .bom table { width: 100%; border-collapse: collapse; font-size: .82rem; }
    .bom th, .bom td { text-align: left; padding: 6px; border-bottom: 1px solid var(--line); }
    .bom .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .bom .sum td { font-weight: 700; border-top: 2px solid var(--ink); }
    @media (min-width: 1280px) { .view-grid { grid-template-columns: 1.15fr 1fr; align-items: start; } }
    @media (max-width: 1000px) { .workspace { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 480px) { .fields { grid-template-columns: minmax(0, 1fr); } .qty { margin-left: 0; } }
  `,
})
export class QuoteConfigurator {
  protected readonly store = inject(WindowQuoteStore);
  readonly added = output<void>();

  protected readonly productTypes: { label: string; value: ProductType }[] = [
    { label: 'Window', value: 'WINDOW' }, { label: 'Door', value: 'DOOR' }, { label: 'Frame only', value: 'FRAME' },
  ];
  protected readonly openingOptions = (Object.keys(OPENING_LABELS) as OpeningType[]).map((o) => ({ label: OPENING_LABELS[o], value: o }));
  protected readonly fillOptions: { label: string; value: Fill }[] = [{ label: 'Glass', value: 'GLASS' }, { label: 'Solid panel', value: 'SOLID' }];

  protected readonly trackCounts = [{ label: 'Auto', value: 0 }, { label: '2-track', value: 2 }, { label: '3-track', value: 3 }, { label: '4-track', value: 4 }];
  protected readonly arrangements: { key: Arrangement; label: string }[] = [
    { key: 'alternate', label: 'Alternate' }, { key: 'each', label: 'One per channel' },
    { key: 'centreFront', label: 'Centre front, sides back' }, { key: 'centreBack', label: 'Centre back, sides front' },
  ];
  protected readonly slides = computed(() => this.d().productType !== 'FRAME' && this.d().rows.some((_, r) => rowSlides(this.d(), r)));
  protected readonly trackOptions = computed(() => {
    const n = this.d().tracks ?? 2;
    return Array.from({ length: n }, (_, i) => ({
      label: `Channel ${i + 1}${i === 0 ? ' · front' : i === n - 1 ? ' · back' : ''}`, value: i + 1,
    }));
  });

  protected readonly activePreset = signal<string>('cas3');
  protected readonly d = signal<Design>(designFromPreset(PRESETS[2], { color: 'WHITE', glass: 'CLR5' }));

  /** Thumbnails in each preset's own material's first colour. */
  protected readonly presetDesigns = computed(() => {
    const cat = this.store.catalog();
    return PRESETS.map((p) => {
      const m = cat?.materials.find((x) => x.code === p.material);
      return { preset: p, design: designFromPreset(p, { color: m?.colors[0] ?? 'WHITE', glass: 'CLR5' }) };
    });
  });

  protected readonly material = computed(() => this.store.catalog()?.materials.find((m) => m.code === this.d().material));
  protected readonly seriesOptions = computed(() =>
    (this.material()?.series ?? []).map((s) => ({ label: `${s.name} (${s.frameDepth} mm)`, value: s.code })));
  protected readonly colorOptions = computed(() => {
    const cat = this.store.catalog(), m = this.material();
    return cat && m ? cat.colors.filter((c) => m.colors.includes(c.code))
      .map((c) => ({ label: c.name + (c.surchargePct ? ` +${c.surchargePct}%` : ''), value: c.code, hex: c.hex })) : [];
  });
  // ---- pricing: by costing (which may be edited) or by sq ft
  protected readonly pricingOptions: { label: string; value: LinePricing }[] = [{ label: 'By costing', value: 'COSTING' }, { label: 'Rate per sq ft', value: 'SQFT' }];
  protected readonly pricing = signal<LinePricing>('COSTING');
  protected readonly ratePerSqft = signal(0);
  /** The costing as edited by hand; null = as calculated. */
  protected readonly costLines = signal<BomLine[] | null>(null);
  protected readonly marginPct = signal<number | null>(null);
  /** The design the costing was edited for: a different size or layout makes the edits stale. */
  private readonly costKey = signal<string | null>(null);
  /** The rest of the line being changed (code, location, notes), kept as they were. */
  private editingLine: QuoteLine | null = null;

  protected readonly line = computed<QuoteLine>(() => ({
    ...(this.editingLine ?? {}), kind: 'DESIGN', design: this.d(), pricing: this.pricing(), ratePerSqft: this.ratePerSqft(),
    costLines: this.costLines(), marginPct: this.marginPct(),
  }));
  protected readonly costed = computed(() => costing(this.store.catalog()!, this.line()));
  protected readonly result = computed(() => lineResult(this.store.catalog()!, this.line(), false)!);
  protected readonly margin = computed(() => this.marginPct() ?? this.store.catalog()?.settings.marginPct ?? 0);
  protected readonly stale = computed(() => !!this.costLines() && this.costKey() !== designKey(this.d()));
  protected readonly cells = computed(() => {
    const d = this.d(), out: { key: string; r: number; c: number; panel: Panel; track: number | null }[] = [];
    d.rows.forEach((_, r) => d.columns.forEach((_, c) => out.push({
      key: `${r}-${c}-${d.columns.length}`, r, c, panel: panelAt(d, r, c),
      track: d.tracks && onTrack(d, r, c) ? trackOf(d, r, c) : null,
    })));
    return out;
  });
  protected readonly gridCols = computed(() => this.d().columns.map((w) => `${Math.max(w, 1)}fr`).join(' '));
  protected readonly gridRows = computed(() => this.d().rows.map((h) => `minmax(70px, ${Math.max(h, 1)}fr)`).join(' '));

  constructor() {
    // the quotation asks to change one of its items
    effect(() => {
      const i = this.store.editingIndex();
      if (i === null) {
        this.editingLine = null;
        return;
      }
      const l = untracked(() => this.store.lines()[i]);
      if (!l?.design) return;
      this.editingLine = structuredClone(l);
      this.d.set(structuredClone(l.design));
      this.pricing.set(l.pricing ?? 'COSTING');
      this.ratePerSqft.set(l.ratePerSqft ?? 0);
      this.costLines.set(l.costLines?.length ? structuredClone(l.costLines) : null);
      this.marginPct.set(l.marginPct ?? null);
      this.costKey.set(l.costLines?.length ? designKey(l.design) : null);
    });
  }

  protected set(patch: Partial<Design>): void {
    this.d.update((d) => ({ ...d, ...patch }));
  }

  protected applyPreset(p: Preset): void {
    const cat = this.store.catalog()!;
    const m = cat.materials.find((x) => x.code === p.material);
    if (!m) return;
    this.activePreset.set(p.id);
    const n = this.store.lines().filter((x) => x.design && (x.design.productType === 'WINDOW') === (p.productType === 'WINDOW')).length + 1;
    this.d.set(designFromPreset(p, { color: m.colors[0], glass: p.productType === 'FRAME' ? 'NONE' : 'CLR5' }, n));
  }

  protected setProductType(t: ProductType): void {
    if (!t) return;
    if (t === 'FRAME') this.set({ productType: t, columns: [this.d().width], rows: [this.d().height], panels: [], glass: 'NONE' });
    else {
      const d = this.d();
      const panels = d.panels.length ? d.panels : [{ opening: (t === 'DOOR' ? 'DOOR_L' : 'FIXED') as OpeningType, fill: (t === 'DOOR' ? 'SOLID' : 'GLASS') as Fill }];
      this.set({ productType: t, panels, glass: d.glass === 'NONE' ? 'CLR5' : d.glass });
    }
  }

  protected setMaterial(code: string): void {
    const m = this.store.catalog()!.materials.find((x) => x.code === code);
    if (!m) return;
    const d = this.d();
    const kind = d.productType === 'WINDOW' ? (d.panels.some((p) => p.opening.startsWith('SLIDING')) ? 'SLIDING' : 'CASEMENT') : 'DOOR';
    const series = (m.series.find((s) => s.kind === kind) ?? m.series[0]).code;
    const color = m.colors.includes(d.color) ? d.color : m.colors[0];
    this.set({ material: code, series, color });
  }

  protected setWidth(w: number | null): void {
    if (w && w >= 200) this.set({ width: w, columns: this.resize(this.d().columns, this.d().width, w) });
  }

  protected setHeight(h: number | null): void {
    if (h && h >= 200) this.set({ height: h, rows: this.resize(this.d().rows, this.d().height, h) });
  }

  private resize(parts: number[], oldTotal: number, total: number): number[] {
    if (parts.length <= 1 || parts.every((x) => x === parts[0])) return evenSplit(total, Math.max(parts.length, 1));
    const scaled = parts.map((x) => Math.round((x * total) / oldTotal / 10) * 10);
    scaled[scaled.length - 1] = total - scaled.slice(0, -1).reduce((a, b) => a + b, 0);
    return scaled;
  }

  protected setCount(which: 'columns' | 'rows', n: number | null): void {
    n = Math.min(Math.max(n ?? 1, 1), which === 'columns' ? 6 : 4);
    const d = this.d();
    if (d[which].length === n) return;
    const next = { ...d, [which]: evenSplit(which === 'columns' ? d.width : d.height, n) } as Design;
    next.panels = [];
    next.rows.forEach((_, r) => next.columns.forEach((_, c) =>
      next.panels.push(r < d.rows.length && c < d.columns.length ? panelAt(d, r, c) : { opening: 'FIXED', fill: 'GLASS' })));
    this.d.set(next);
  }

  /** Change one division; the last (or the one before it) takes up the difference, so the overall size stays. */
  protected setPart(which: 'columns' | 'rows', i: number, v: number | null): void {
    if (v === null) return;
    const d = this.d(), parts = [...d[which]], total = which === 'columns' ? d.width : d.height;
    const k = i === parts.length - 1 ? parts.length - 2 : parts.length - 1;
    const rest = total - parts.reduce((s, x, j) => (j === i || j === k ? s : s + x), 0) - v;
    if (v < 150 || rest < 150) {
      this.d.set({ ...d }); // put the field back
      return;
    }
    parts[i] = v;
    parts[k] = rest;
    this.set({ [which]: parts } as Partial<Design>);
  }

  protected setPanel(r: number, c: number, patch: Partial<Panel>): void {
    const d = this.d();
    const panels: Panel[] = [];
    d.rows.forEach((_, rr) => d.columns.forEach((_, cc) => {
      const p = panelAt(d, rr, cc);
      panels.push(rr === r && cc === c ? { ...p, ...patch } : p);
    }));
    this.set({ panels });
  }

  /** 0 = automatic. Channels beyond the new count move to the back one. */
  protected setTracks(n: number): void {
    const d = this.d();
    if (!n) {
      this.set({ tracks: undefined });
      return;
    }
    const panels = d.panels.map((p) => (p.track && p.track > n ? { ...p, track: n } : p));
    this.set({ tracks: n, panels });
    if (!d.tracks) this.arrange(n >= 3 && d.columns.length === 3 ? 'centreFront' : 'alternate');
  }

  /** Puts the channel panels of each sliding row in their channels, left to right. */
  protected arrange(kind: Arrangement): void {
    const d = this.d(), n = d.tracks ?? 2;
    const tracks = new Map<string, number>();
    d.rows.forEach((_, r) => {
      const idx = d.columns.map((_, c) => c).filter((c) => onTrack(d, r, c));
      const m = idx.length;
      const middle = (i: number) => (m % 2 ? i === (m - 1) / 2 : i === m / 2 - 1 || i === m / 2);
      idx.forEach((c, i) => {
        const t = kind === 'alternate' ? (i % n) + 1
          : kind === 'each' ? Math.min(i + 1, n)
          : kind === 'centreFront' ? (middle(i) ? 1 : n)
          : (middle(i) ? n : 1);
        tracks.set(`${r}-${c}`, t);
      });
    });
    const panels: Panel[] = [];
    d.rows.forEach((_, r) => d.columns.forEach((_, c) => {
      const p = panelAt(d, r, c), t = tracks.get(`${r}-${c}`);
      panels.push(t ? { ...p, track: t } : p);
    }));
    this.set({ panels });
  }

  // ---- the costing breakdown, edited by hand
  /** The first change copies the calculated lines; from then on every line is its qty × rate. */
  private editable(): BomLine[] {
    return this.costLines() ?? structuredClone(calculatePrice(this.store.catalog()!, this.d()).lines);
  }

  private setCost(lines: BomLine[]): void {
    if (!this.costLines()) this.costKey.set(designKey(this.d()));
    this.costLines.set(lines.map((l) => ({ ...l, amount: Math.round((+l.qty || 0) * (+l.rate || 0) * 100) / 100 })));
  }

  protected editCost(i: number, p: Partial<BomLine>): void {
    this.setCost(this.editable().map((l, k) => (k === i ? { ...l, ...p } : l)));
  }

  /** The units a cost line can be in; one the line already has stays on the list. */
  protected unitOptions(current: string | null | undefined): string[] {
    return current && !COST_UNITS.includes(current) ? [current, ...COST_UNITS] : COST_UNITS;
  }

  /**
   * A new unit for a cost line: between m and rft, or sqm and sqft, the quantity is converted so the same amount of
   * material is costed; the rate is then typed per the new unit.
   */
  protected setCostUnit(i: number, l: BomLine, unit: string): void {
    const f = UNIT_FACTOR[`${l.unit}>${unit}`];
    this.editCost(i, f ? { unit, qty: Math.round((+l.qty || 0) * f * 1000) / 1000 } : { unit });
  }

  protected removeCost(i: number): void {
    this.setCost(this.editable().filter((_, k) => k !== i));
  }

  protected addCost(): void {
    this.setCost([...this.editable(), { category: 'OTHER', description: 'New cost', qty: 1, unit: 'nos', rate: 0, amount: 0 }]);
  }

  protected resetCost(): void {
    this.costLines.set(null);
    this.marginPct.set(null);
    this.costKey.set(null);
  }

  protected addToQuote(): void {
    this.store.upsert(structuredClone(this.line()));
    this.resetCost();
    this.editingLine = null;
    this.added.emit();
  }

  protected cancelEdit(): void {
    this.store.editingIndex.set(null);
    this.resetCost();
  }
}
