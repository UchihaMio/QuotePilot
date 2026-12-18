import type { Money, Status } from "./rfq.ts";

export interface RetailRequest {
  id: string;
  sku: string;
  quantity: number;
  unit: "set";
  matchingEnvelopeRequired: boolean;
  singleDelivery: boolean;
  requiredArrivalDate: string;
  destination: string;
  budget: Money<"AUD">;
}

export interface ShippingOption {
  service: "standard" | "priority";
  quantitySets: number;
  singleShipment: boolean | null;
  dispatchDate: string | null;
  estimatedArrivalDate: string | null;
  committedArrivalDate: string | null;
  destination: string;
  extraPerOrderMinor: number | null;
  source: string;
}

export interface RetailQuote {
  supplier: string;
  company: string;
  sku: string;
  includesEnvelope: boolean | null;
  priceUnit: "pack" | "set";
  setsPerPriceUnit: number;
  priceMinor: number;
  minOrderQty: number;
  minOrderUnit: "pack" | "set";
  wholePacksOnly: boolean;
  tiers?: { minimumSets: number; priceMinor: number }[];
  setupFeeMinor: number | null;
  freightIncluded: boolean | null;
  taxBasis: "exGST" | "incGST" | null;
  shipping: ShippingOption[];
}

export interface RetailResult {
  quote: RetailQuote;
  option: ShippingOption;
  orderSets: number;
  units: number;
  orderMinor: number | null;
  totalMinor: number | null;
  status: Status;
  reasons: string[];
  rank: number | null;
}
