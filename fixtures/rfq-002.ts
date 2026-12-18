import type { RetailQuote, RetailRequest, ShippingOption } from "../lib/contracts/retail.ts";

const destination = "Melbourne warehouse";
export const request: RetailRequest = {
  id: "RFQ-002", sku: "WQ-27", quantity: 12000, unit: "set",
  matchingEnvelopeRequired: true, singleDelivery: true, destination,
  requiredArrivalDate: "2026-11-20", budget: { currency: "AUD", minor: 1000000 },
};

const standard: ShippingOption = {
  service: "standard", quantitySets: 12000, singleShipment: null,
  dispatchDate: "2026-11-16", estimatedArrivalDate: null, committedArrivalDate: null,
  destination, extraPerOrderMinor: 0, source: "A-V1",
};
const delivery = { ...standard, dispatchDate: null, singleShipment: true };
const common = {
  sku: "WQ-27", includesEnvelope: true, taxBasis: "exGST", freightIncluded: true,
  priceUnit: "set", setsPerPriceUnit: 1, minOrderUnit: "set", wholePacksOnly: false,
  setupFeeMinor: 0,
} as const;
export const quotes: RetailQuote[] = [
  { ...common, supplier: "A", company: "Saltfern Print", minOrderQty: 6000,
    priceMinor: 74, setupFeeMinor: 36000, shipping: [standard] },
  { ...common, supplier: "B", company: "Paper Kite Studio", minOrderQty: 250,
    priceUnit: "pack", minOrderUnit: "pack", setsPerPriceUnit: 24, wholePacksOnly: true,
    priceMinor: 1944, shipping: [{ ...delivery, source: "B-V1", committedArrivalDate: "2026-11-18" }] },
  { ...common, supplier: "C", company: "Blue Finch Press", minOrderQty: 15000,
    priceMinor: 68, tiers: [{ minimumSets: 15000, priceMinor: 68 }, { minimumSets: 30000, priceMinor: 61 }],
    shipping: [{ ...delivery, source: "C-V1", quantitySets: 15000, committedArrivalDate: "2026-11-12" }] },
];

const priority: ShippingOption = {
  ...delivery, service: "priority", source: "A-V2", committedArrivalDate: "2026-11-20", extraPerOrderMinor: 24000,
};
export const responses: ShippingOption[] = [
  priority,
  { ...standard, source: "A-R1", estimatedArrivalDate: "2026-11-19" },
  { ...priority, source: "A-R2", extraPerOrderMinor: 48000 },
  { ...delivery, source: "A-R3", committedArrivalDate: "2026-11-21", dispatchDate: standard.dispatchDate },
];
