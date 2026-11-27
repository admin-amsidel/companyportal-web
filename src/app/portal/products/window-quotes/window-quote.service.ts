/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_BASE } from '../../portal.config';
import { Catalog, Customer, DiscountType, GstMode, PricedLine, QuoteFormat, QuoteLine, QuoteOptions } from './models';

export type QuoteStatus = 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED';

/** The letterhead a quotation prints with: the brand's own details and logo. */
export interface Letterhead {
  id: number;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  gstNumber: string | null;
  currency: string;
  logoUpdatedAt: string | null;
  bankAccountNumber: string | null;
  ifscCode: string | null;
}

export interface WindowQuoteSetup {
  catalog: Catalog;
  brands: Letterhead[];
}

export interface WindowQuoteView extends Customer {
  id: number;
  number: string;
  brand: Letterhead;
  createdBy: string | null;
  quoteDate: string;
  validUntil: string;
  status: QuoteStatus;
  format: QuoteFormat;
  lines: PricedLine[];
  options: QuoteOptions | null;
  subtotal: number;
  transport: number;
  discountValue: number;
  discountType: DiscountType;
  discount: number;
  gstMode: GstMode;
  gstPct: number;
  gst: number;
  grandTotal: number;
  currency: string;
}

export interface WindowQuoteSummary {
  id: number;
  number: string;
  brandCode: string;
  createdBy: string | null;
  quoteDate: string;
  validUntil: string;
  status: QuoteStatus;
  format: QuoteFormat;
  customerName: string;
  customerPhone: string | null;
  itemCount: number;
  grandTotal: number;
  currency: string;
}

export interface WindowQuoteBody extends Customer {
  brandId: number | null;
  format: QuoteFormat;
  lines: QuoteLine[];
  transport: number;
  discountValue: number;
  discountType: DiscountType;
  gstMode: GstMode;
  gstPct: number;
  options: QuoteOptions;
}

export const STATUS_LABELS: Record<QuoteStatus, string> = { DRAFT: 'Draft', SENT: 'Sent', ACCEPTED: 'Accepted', REJECTED: 'Rejected' };
export const STATUS_SEVERITY: Record<QuoteStatus, 'secondary' | 'info' | 'success' | 'danger'> = {
  DRAFT: 'secondary', SENT: 'info', ACCEPTED: 'success', REJECTED: 'danger',
};

/** Product portal > Sales > Door & window quotes (/api/window-quotes). */
@Injectable({ providedIn: 'root' })
export class WindowQuoteService {
  private readonly http = inject(HttpClient);
  private readonly base = `${API_BASE}/api/window-quotes`;

  setup(): Observable<WindowQuoteSetup> {
    return this.http.get<WindowQuoteSetup>(`${this.base}/setup`);
  }

  list(brandId: number | null): Observable<WindowQuoteSummary[]> {
    const params = brandId ? new HttpParams().set('brandId', brandId) : undefined;
    return this.http.get<WindowQuoteSummary[]>(this.base, { params });
  }

  /** The texts and bank details of the latest quotation for the brand; null = none yet. */
  defaults(brandId: number | null): Observable<QuoteOptions | null> {
    const params = brandId ? new HttpParams().set('brandId', brandId) : undefined;
    return this.http.get<QuoteOptions | null>(`${this.base}/defaults`, { params });
  }

  get(id: number): Observable<WindowQuoteView> {
    return this.http.get<WindowQuoteView>(`${this.base}/${id}`);
  }

  create(body: WindowQuoteBody): Observable<WindowQuoteView> {
    return this.http.post<WindowQuoteView>(this.base, body);
  }

  status(id: number, status: QuoteStatus): Observable<WindowQuoteView> {
    return this.http.patch<WindowQuoteView>(`${this.base}/${id}/status`, { status });
  }

  remove(id: number): Observable<void> {
    return this.http.delete<void>(`${this.base}/${id}`);
  }
}
