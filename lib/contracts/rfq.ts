export type Currency = "USD" | "CNY" | "AUD";
export type Money<C extends Currency = "USD" | "CNY"> = { minor: number; currency: C };
export type Supplier = "A" | "B" | "C" | "D";
export type Status = "eligible" | "needs_clarification" | "ineligible";

export interface Requirement {
  id: string;
  product: string;
  quantity: number;
  powerHp: number;
  fuel: string;
  attachmentMm: number;
  maxProductionDays: number;
  minWarrantyMonths: number;
  budget: Money;
  tradeTerm: string;
  cnyPerUsd: number;
}

export type EvidenceField = "configuration" | "price" | "quantity" | "production" | "warranty" | "terms";
export interface Evidence {
  source: string;
  location: string;
  quote: string;
  fields: EvidenceField[];
}

export interface Warranty {
  scope: "complete" | "engine" | "unknown" | "refused";
  months: number | null;
}

export interface Quote {
  supplier: Supplier;
  company: string;
  model: string;
  sourceVersion: number;
  powerHp: number;
  fuel: string;
  tradeTerm: string;
  unitPrice: Money;
  tiers?: { minimum: number; maximum: number | null; price: Money }[];
  standardMm: number;
  offeredMm: number;
  upgrade: Money | null;
  moq: number;
  productionDays: number;
  warranty: Warranty;
  evidence: Evidence[];
}

export interface Assessment {
  supplier: Supplier;
  orderQuantity: number;
  comparableUnitUsd: Money | null;
  totalUsd: Money | null;
  orderTotalUsd: Money | null;
  status: Status;
  reasons: string[];
  rank: number | null;
}

export interface Version {
  number: number;
  quotes: Quote[];
  review: string;
  timestamp: string;
  draftId?: string;
}

export interface Draft {
  id: string;
  projectId: string;
  baseVersion: number;
  quote: Quote;
  response: Evidence;
  initialUpgrade: Money | null;
  initialWarranty: Warranty;
}

export interface Selection {
  version: number;
  supplier: Supplier;
  reason: string;
}

export interface Project {
  instanceId: string;
  requirement: Requirement;
  versions: Version[];
  selection: Selection | null;
}
