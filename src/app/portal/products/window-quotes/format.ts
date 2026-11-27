/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { Pipe, PipeTransform } from '@angular/core';

const cache = new Map<string, Intl.NumberFormat>();

export function money(v: number, currency = 'INR', decimals = 0): string {
  const k = currency + decimals;
  if (!cache.has(k)) cache.set(k, new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals }));
  return cache.get(k)!.format(v ?? 0);
}

@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(v: number, currency = 'INR', decimals = 0) { return money(v, currency, decimals); }
}
