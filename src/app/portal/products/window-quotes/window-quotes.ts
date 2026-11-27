/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal, ViewEncapsulation } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { AuthService } from '../../auth.service';
import { ExcelTable } from '../../excel-export';
import { apiProblem } from '../../portal.models';
import { QuoteDesignDoc } from './design-doc';
import { MoneyPipe } from './format';
import { QuoteFormat } from './models';
import { QuoteConfigurator } from './quote-configurator';
import { docFromDraft, docFromSaved } from './quote-doc';
import { QuoteEditor } from './quote-editor';
import { defaultOptions, withBrand } from './quote-texts';
import { QuoteTableDoc } from './table-doc';
import { QuoteStatus, STATUS_LABELS, STATUS_SEVERITY, WindowQuoteService, WindowQuoteSummary } from './window-quote.service';
import { WindowQuoteStore } from './window-quote.store';

type View = 'design' | 'quote' | 'saved';

/**
 * Product portal > Sales > Door & window quotes: design doors and windows with drawings and a costing that can be
 * edited, collect them with other items (sq ft, numbers, running feet, lump sums) and headings into a quotation, and
 * print it in the Table format or the Design layout, on the brand's letterhead. The server works every figure out
 * again when the quotation is saved.
 */
@Component({
  selector: 'app-window-quotes',
  imports: [DatePipe, FormsModule, ButtonModule, MessageModule, SelectModule, SelectButtonModule, TableModule, TagModule, ExcelTable, MoneyPipe,
    QuoteConfigurator, QuoteEditor, QuoteTableDoc, QuoteDesignDoc],
  template: `
    <div class="p-head wq-no-print">
      <div>
        <h1>Door &amp; window quotes</h1>
        <p>Design doors and windows, add other items, and print the quotation as a table or with the drawings.</p>
      </div>
      <div class="head-actions">
        @if (store.brands().length > 1) {
          <p-select [options]="store.brands()" optionLabel="name" optionValue="id" placeholder="Choose the brand" appendTo="body" ariaLabel="Brand"
                    [ngModel]="store.brandId()" (ngModelChange)="pickBrand($event)" />
        }
        <p-selectbutton [options]="views()" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabel="View"
                        [ngModel]="view()" (ngModelChange)="go($event)" />
      </div>
    </div>

    @if (error()) { <p-message severity="error" styleClass="page-message wq-no-print">{{ error() }}</p-message> }

    @if (!store.catalog()) {
      @if (!error()) { <p class="p-loading">Loading the catalogue…</p> }
    } @else {
      @switch (view()) {
        @case ('design') { <app-quote-configurator (added)="go('quote')" /> }
        @case ('quote') {
          @if (store.saved(); as q) {
            <div class="wq-bar wq-no-print">
              <p-button label="Back to editing" icon="pi pi-arrow-left" [text]="true" (onClick)="store.saved.set(null)" />
              <span class="wq-grow"></span>
              <p-selectbutton [options]="formats" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabel="Print format"
                              [ngModel]="printFormat() ?? q.format" (ngModelChange)="printFormat.set($event)" />
              <p-select [options]="statusOptions" optionLabel="label" optionValue="value" appendTo="body" ariaLabel="Status"
                        [ngModel]="q.status" (ngModelChange)="setStatus($event)" />
              <p-button label="New quotation" icon="pi pi-file" severity="secondary" [outlined]="true" (onClick)="startNew()" />
              <p-button label="Print / Save PDF" icon="pi pi-print" (onClick)="print()" />
            </div>
            @let sd = savedDoc()!;
            <div class="wq-paper">
              @if (sd.format === 'TABLE') { <app-quote-table-doc [doc]="sd" /> } @else { <app-quote-design-doc [doc]="sd" /> }
            </div>
          } @else {
            <app-quote-editor (newDesign)="newDesign()" (editItem)="go('design')" (saved)="afterSave()" />
            <section class="wq-preview wq-no-print">
              <h2>Preview <small>{{ store.format() === 'TABLE' ? 'Table format' : 'Design layout' }} · save to number and print it</small></h2>
              @if (store.format() === 'TABLE') { <app-quote-table-doc [doc]="draftDoc()" /> } @else { <app-quote-design-doc [doc]="draftDoc()" /> }
            </section>
          }
        }
        @case ('saved') {
          <section class="p-card">
            <h2>Saved quotations</h2>
            <p-table appExcel="Door and window quotes" [value]="saved()" dataKey="id" styleClass="p-stack" [loading]="loading()"
                     [paginator]="saved().length > 25" [rows]="25" [rowsPerPageOptions]="[25, 50, 100]">
              <ng-template #header>
                <tr><th pSortableColumn="number">Number <p-sortIcon field="number" /></th><th pSortableColumn="quoteDate">Date <p-sortIcon field="quoteDate" /></th>
                  <th pSortableColumn="customerName">Customer <p-sortIcon field="customerName" /></th><th>Format</th><th class="num">Lines</th>
                  <th class="num" pSortableColumn="grandTotal">Total <p-sortIcon field="grandTotal" /></th><th>Status</th><th>Made by</th><th></th></tr>
              </ng-template>
              <ng-template #body let-r>
                <tr>
                  <td data-label="Number"><a href="" (click)="$event.preventDefault(); open(r)"><b>{{ r.number }}</b></a>@if (store.brands().length > 1) { <small class="muted block">{{ r.brandCode }}</small> }</td>
                  <td data-label="Date" class="nowrap">{{ r.quoteDate | date: 'd MMM y' }}<small class="muted block">valid to {{ r.validUntil | date: 'd MMM' }}</small></td>
                  <td data-label="Customer">{{ r.customerName }}@if (r.customerPhone) { <small class="muted block">{{ r.customerPhone }}</small> }</td>
                  <td data-label="Format">{{ r.format === 'TABLE' ? 'Table' : 'Design layout' }}</td>
                  <td data-label="Lines" class="num">{{ r.itemCount }}</td>
                  <td data-label="Total" class="num">{{ r.grandTotal | money: r.currency : 2 }}</td>
                  <td data-label="Status"><p-tag [value]="statusLabel(r.status)" [severity]="severity(r.status)" /></td>
                  <td data-label="Made by">{{ r.createdBy || '—' }}</td>
                  <td class="acts">
                    <p-button icon="pi pi-eye" [text]="true" [rounded]="true" ariaLabel="Open" (onClick)="open(r)" />
                    @if (auth.isAdmin()) { <p-button icon="pi pi-trash" [text]="true" [rounded]="true" severity="danger" ariaLabel="Delete" (onClick)="remove(r)" /> }
                  </td>
                </tr>
              </ng-template>
              <ng-template #emptymessage><tr><td colspan="9" class="p-empty">No quotations saved yet.</td></tr></ng-template>
            </p-table>
          </section>
        }
      }
    }
  `,
  styles: `
    app-window-quotes h2 { font-size: 1.1rem; margin: 0 0 14px; }
    app-window-quotes h2 small { font-weight: 400; color: var(--muted); font-size: .8rem; margin-left: 6px; }
    app-window-quotes .muted { color: var(--muted); }
    app-window-quotes .block { display: block; }
    app-window-quotes .nowrap { white-space: nowrap; }
    app-window-quotes small { font-size: .78rem; }
    app-window-quotes .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    app-window-quotes .acts { white-space: nowrap; text-align: right; }
    app-window-quotes .wq-bar { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-bottom: 16px; }
    app-window-quotes .wq-grow { flex: 1 1 auto; }
    app-window-quotes .wq-preview { margin-top: 24px; }
    @media (max-width: 760px) { app-window-quotes .num, app-window-quotes .acts { text-align: left; } }

    /* Print / Save PDF: only the quotation, without the portal around it */
    @media print {
      @page { size: A4; margin: 10mm 12mm; }
      body.wq-print { background: #fff !important; }
      body.wq-print .p-top, body.wq-print .p-side, body.wq-print .wq-no-print, body.wq-print app-team-chat,
      body.wq-print app-notification-bell, body.wq-print .p-toast, body.wq-print .p-drawer { display: none !important; }
      body.wq-print .p-layout, body.wq-print .p-main { display: block !important; padding: 0 !important; margin: 0 !important; }
      body.wq-print * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  `,
  // unscoped: the print rules reach the portal frame around the page
  encapsulation: ViewEncapsulation.None,
})
export class WindowQuotes implements OnInit {
  protected readonly store = inject(WindowQuoteStore);
  protected readonly auth = inject(AuthService);
  private readonly api = inject(WindowQuoteService);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);

  protected readonly formats: { label: string; value: QuoteFormat }[] = [{ label: 'Table format', value: 'TABLE' }, { label: 'Design layout', value: 'DESIGN' }];
  protected readonly statusOptions = (Object.keys(STATUS_LABELS) as QuoteStatus[]).map((s) => ({ label: STATUS_LABELS[s], value: s }));
  protected readonly view = signal<View>('design');
  protected readonly views = computed(() => [
    { label: 'Design', value: 'design' as View },
    { label: `Quotation (${this.store.pricedCount()})`, value: 'quote' as View },
    { label: 'Saved', value: 'saved' as View },
  ]);
  protected readonly error = signal('');
  protected readonly loading = signal(false);
  protected readonly saved = signal<WindowQuoteSummary[]>([]);
  /** The format a saved quotation is shown and printed in; null = the one it was saved with. */
  protected readonly printFormat = signal<QuoteFormat | null>(null);

  protected readonly draftDoc = computed(() => docFromDraft(this.store));
  protected readonly savedDoc = computed(() => {
    const q = this.store.saved();
    return q ? docFromSaved(q, this.printFormat() ?? q.format) : null;
  });

  protected statusLabel(s: QuoteStatus): string {
    return STATUS_LABELS[s];
  }
  protected severity(s: QuoteStatus) {
    return STATUS_SEVERITY[s];
  }

  ngOnInit(): void {
    if (this.store.catalog()) return;
    this.api.setup().subscribe({
      next: (s) => {
        this.store.brands.set(s.brands);
        if (!s.brands.some((b) => b.id === this.store.brandId())) this.store.brandId.set(s.brands.length === 1 ? s.brands[0].id : null);
        this.store.gstPct.set(s.catalog.settings.taxPct);
        this.store.catalog.set(s.catalog);
        this.loadDefaults();
      },
      error: (e) => this.error.set(apiProblem(e).message),
    });
  }

  /** The brand's latest texts and bank details, unless the texts were already changed by hand. */
  private loadDefaults(): void {
    if (this.store.optionsEdited()) return;
    const brand = this.store.brand();
    this.store.options.set(defaultOptions(brand));
    if (!brand) return;
    this.api.defaults(brand.id).subscribe({
      next: (o) => { if (o && !this.store.optionsEdited() && this.store.brand()?.id === brand.id) this.store.options.set(withBrand(o, brand)); },
      error: () => { /* the built-in texts stay */ },
    });
  }

  protected go(v: View): void {
    if (!v) return;
    this.view.set(v);
    if (v === 'saved') this.loadSaved();
  }

  protected newDesign(): void {
    this.store.editingIndex.set(null);
    this.go('design');
  }

  protected pickBrand(id: number | null): void {
    this.store.brandId.set(id);
    this.loadDefaults();
    if (this.view() === 'saved') this.loadSaved();
  }

  protected afterSave(): void {
    this.printFormat.set(null);
    this.loadSaved();
  }

  loadSaved(): void {
    this.loading.set(true);
    this.api.list(this.store.brandId()).subscribe({
      next: (list) => { this.saved.set(list); this.loading.set(false); },
      error: (e) => { this.loading.set(false); this.error.set(apiProblem(e).message); },
    });
  }

  protected open(r: WindowQuoteSummary): void {
    this.api.get(r.id).subscribe({
      next: (q) => { this.printFormat.set(null); this.store.saved.set(q); this.view.set('quote'); },
      error: (e) => this.error.set(apiProblem(e).message),
    });
  }

  protected setStatus(status: QuoteStatus): void {
    const q = this.store.saved();
    if (!q || q.status === status) return;
    this.api.status(q.id, status).subscribe({
      next: (v) => { this.store.saved.set(v); this.loadSaved(); },
      error: (e) => this.error.set(apiProblem(e).message),
    });
  }

  protected startNew(): void {
    this.store.reset();
    this.go('design');
  }

  protected print(): void {
    document.body.classList.add('wq-print');
    const done = () => { document.body.classList.remove('wq-print'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    window.print();
  }

  protected remove(r: WindowQuoteSummary): void {
    this.confirm.confirm({
      header: 'Delete quotation',
      message: `Delete ${r.number} for ${r.customerName}? This cannot be undone.`,
      icon: 'pi pi-trash', acceptLabel: 'Delete', rejectLabel: 'Keep', acceptButtonProps: { severity: 'danger' }, rejectButtonProps: { outlined: true },
      accept: () => this.api.remove(r.id).subscribe({
        next: () => {
          this.toast.add({ severity: 'success', summary: 'Deleted', detail: r.number });
          if (this.store.saved()?.id === r.id) this.store.saved.set(null);
          this.loadSaved();
        },
        error: (e) => this.error.set(apiProblem(e).message),
      }),
    });
  }
}
