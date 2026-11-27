/*
 * Copyright (c) 2026 IANEL Technologies. All rights reserved.
 * Designed and developed by IANEL Technologies.
 */
import { QuoteOptions } from './models';
import { Letterhead } from './window-quote.service';

// The texts a new quotation starts with, until the brand has saved one (then its latest texts are used).

const TERMS_TABLE = `Including all of taxes
60% advance along with P.O for order confirmation, balance 40% on delivery
Validity of quotation 10 days
Statutory charges if any will be extra
All civil work, electrical works and accessories for exact wall openings will be customer scope
Products once ordered cannot be cancelled or modified
Goods once sold will not be taken back`;

const LETTER = `We are delighted that you are considering our range of windows and doors for your premises.
Our windows and doors give better protection from noise, heat, rain, dust and pollution.
In preparing this proposal, we have suggested designs that enhance your comfort and aesthetics from inside and improve the facade of the building.
We have a well-established service network to deliver seamless service at your doorstep. Our offer comprises the following, enclosed for your kind perusal:
a. Window design, specification and value
b. Terms and Conditions
We look forward to being of service to you.`;

const termsDesign = (company: string) => `Payment terms:
a. 100% advance along with order, if it is less than INR 1,00,000.
b. 50% advance along with order, 50% before delivery, if it is more than INR 1,00,000.
Validity of quote 30 days; total execution of the project should be completed latest by 3 months.
P.O & payments should be made in the name of ${company}.
The prices are based on the sizes provided by the customer. The prices are valid for variation in sizes up to +/- 30 mm per window, provided the design and style of the product remain unchanged. The customer will be charged on a pro-rata basis for any difference between the actual and given sizes beyond this variation.
After handing over the windows, cleaning is not in our scope.
Window security tape should not be removed while installing windows. After installation, security tape will be removed by us at INR 100 per window.
If any other commitments were given by our sales team, please call us before placing the order.
After handing over, any service required for windows & doors will be chargeable. Per visit - INR 350.
Material unloading & storage will be in customer scope.
All disputes are subject to local jurisdiction only.`;

const PREREQ = `Walls should be plastered from inside and outside, with inside POP complete.
All jambs, sills and soffits should be plastered.
Flooring (where doors have to be installed) should be complete.
Aperture should be smooth.
Base and top of window should be water levelled and sides should be in vertical plumb.
Sill width should be more than the window width.
Opening should be accessible from inside for installation.
Grills: adequate care should be taken if grills have to be installed.
a. For horizontal slider windows: grill should be provided on the outer face of the slider before installation of the window.
b. For casement windows: screw type grill is recommended after installation of the casement window.
Installation should happen before the last coat of paint. At least one coat of paint should be done before installation begins.
Scaffolding / bracing should not obstruct the openings where windows are to be installed.`;

/** The starting texts for a brand: its name in the terms and its bank account, if the brand has one. */
export function defaultOptions(brand: Letterhead | null): QuoteOptions {
  const company = (brand?.name ?? 'the company').toUpperCase();
  return {
    roundLines: true, gstSplit: true, coverLetter: true,
    letter: LETTER, termsTable: TERMS_TABLE, termsDesign: termsDesign(company), prerequisites: PREREQ,
    project: '', place: '', website: '',
    bankAccountName: brand ? company : '', bankAccountNo: brand?.bankAccountNumber ?? '', bankName: '', bankBranch: '', bankIfsc: brand?.ifscCode ?? '',
  };
}

/** A brand's own details on top of the texts of an earlier quotation (the project is per quotation). */
export function withBrand(saved: QuoteOptions, brand: Letterhead | null): QuoteOptions {
  const base = defaultOptions(brand);
  return { ...base, ...saved, project: '', bankAccountNo: saved.bankAccountNo || base.bankAccountNo, bankIfsc: saved.bankIfsc || base.bankIfsc };
}
