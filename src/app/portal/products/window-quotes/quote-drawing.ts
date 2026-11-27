/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { frontViewSvg, topViewSvg } from './layout-engine';
import { Design } from './models';
import { WindowQuoteStore } from './window-quote.store';

/** The front or top view of a design. The SVG comes from our own layout engine (numbers only, no user HTML). */
@Component({
  selector: 'app-quote-drawing',
  template: `<div class="drawing" role="img" [attr.aria-label]="(view() === 'front' ? 'Front view of ' : 'Top view of ') + design().label" [innerHTML]="svg()"></div>`,
  styles: `
    :host { display: block; }
    .drawing { width: 100%; }
    .drawing ::ng-deep svg { width: 100%; height: auto; max-height: var(--max-h, 460px); display: block; }
  `,
})
export class QuoteDrawing {
  private readonly store = inject(WindowQuoteStore);
  private readonly sanitizer = inject(DomSanitizer);
  readonly design = input.required<Design>();
  readonly view = input<'front' | 'top'>('front');
  readonly labels = input(true);

  protected readonly svg = computed<SafeHtml>(() => {
    const d = this.design();
    const ps = this.store.series(d);
    if (!ps || d.width < 100 || d.height < 100) return '';
    const opts = { frameHex: this.store.colorHex(d), showLabels: this.labels() };
    const s = this.view() === 'front' ? frontViewSvg(d, ps, opts) : topViewSvg(d, ps, opts);
    return this.sanitizer.bypassSecurityTrustHtml(s);
  });
}
