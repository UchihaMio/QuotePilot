import { z } from "zod";
import { requirement } from "../../fixtures/rfq-001.ts";
import { request } from "../../fixtures/rfq-002.ts";
import { compare } from "../domain/assessment.ts";
import { compareRetail } from "../domain/retail.ts";

export const projectIds = z.enum(["RFQ-001","RFQ-002"]);
export type ProjectId = z.infer<typeof projectIds>;
const amount = z.int().min(0).max(1000000000);
const positive = z.int().positive().max(1000000);
const name = z.string().trim().min(1).max(150);
const unit = z.enum(["pack","set"]);
const shipping = z.strictObject({
  service: z.enum(["standard","priority"]), quantitySets: positive,
  singleShipment: z.boolean().nullable(), dispatchDate: z.iso.date().nullable(),
  estimatedArrivalDate: z.iso.date().nullable(), committedArrivalDate: z.iso.date().nullable(),
  destination: name, extraPerOrderMinor: amount.nullable(),
});
export const machine = z.strictObject({
  company: name, model: name, powerHp: positive, fuel: name, tradeTerm: name,
  currency: z.enum(["USD","CNY"]), basePriceMinor: amount, standardMm: positive,
  offeredMm: positive, upgradeFeeMinor: amount.nullable(), moq: positive, productionDays: positive,
  warranty: z.strictObject({scope:z.enum(["complete","engine","unknown","refused"]), months:amount.nullable()}),
  tiers: z.array(z.strictObject({minimum:positive,maximum:positive.nullable(),priceMinor:amount})).optional(),
});
export const retail = z.strictObject({
  company:name, sku:name, currency:z.literal("AUD"), includesEnvelope:z.boolean().nullable(),
  priceUnit:unit, setsPerPriceUnit:positive, priceMinor:amount, minOrderQty:positive,
  minOrderUnit:unit, wholePacksOnly:z.boolean(), setupFeeMinor:amount.nullable(),
  freightIncluded:z.boolean().nullable(), taxBasis:z.enum(["exGST","incGST"]).nullable(),
  tiers:z.array(z.strictObject({minimumSets:positive,priceMinor:amount})).optional(),
  shipping:z.array(shipping).min(1).max(2),
});
export const facts = z.record(z.string(),z.unknown());
export type Facts = z.infer<typeof facts>;
export const citation = z.strictObject({field:name,quote:z.string().trim().min(1).max(1200),location:name});
export const extraction = z.strictObject({
  supplierId:name, changes:facts, evidence:z.array(citation).max(80),
  openIssues:z.array(name), conflicts:z.array(name),
});
export type Extraction = z.infer<typeof extraction>;
export const explanation = z.strictObject({summary:z.string().min(1).max(2000),emailDraft:z.string().max(3000)});
export type Analysis = Extraction & z.infer<typeof explanation> & {merged:Facts};
export interface Entry extends Analysis {
  version:number;
  raw:string;
  reviewed: Facts;
  time:string;
}
export const schemaFor = (id:ProjectId) => id === "RFQ-001" ? machine : retail;
export const needs = (id:ProjectId) => id === "RFQ-001" ? requirement : request;
export function mergeFacts(previous:Facts,changes:Facts): Facts {
  const result = {...previous,...changes};
  if (Array.isArray(previous.shipping) && Array.isArray(changes.shipping)) {
    const options = new Map(previous.shipping.map(item=>[item.service,item]));
    for (const item of changes.shipping) options.set(item.service,item);
    result.shipping = [...options.values()];
  }
  return result;
}

export function checkFacts(id:ProjectId, data:Facts) {
  const result = schemaFor(id).safeParse(data);
  if (!result.success) return result.error.issues.map(issue=>issue.path.join(".") || issue.message);
  const value = result.data;
  if ("shipping" in value) {
    if (new Set(value.shipping.map(item=>item.service)).size !== value.shipping.length) return ["shipping 重复配送方式"];
    if (value.priceUnit === "set" && value.setsPerPriceUnit !== 1) return ["setsPerPriceUnit"];
  }
  return [];
}
export function evaluate(id:ProjectId, records:Record<string,Facts>) {
  const entries = Object.entries(records).filter(([,data])=>!checkFacts(id,data).length);
  if (id === "RFQ-001") {
    const quotes = entries.map(([key,data])=>{
      const q = machine.parse(data);
      const price = (minor:number)=>({minor,currency:q.currency});
      return {...q,supplier:z.enum(["A","B","C","D"]).parse(key),sourceVersion:1,evidence:[],
        unitPrice:price(q.basePriceMinor), upgrade:q.upgradeFeeMinor === null ? null : price(q.upgradeFeeMinor),
        tiers:q.tiers?.map(t=>({...t,price:price(t.priceMinor)}))};
    });
    return compare(quotes,requirement).map(row=>({
      supplier:row.supplier,status:row.status,rank:row.rank,reasons:row.reasons,
      total:row.totalUsd,minimum:row.orderTotalUsd,
    }));
  }
  const quotes = entries.map(([supplier,data])=>{
    const q = retail.parse(data);
    return {...q,supplier,shipping:q.shipping.map(option=>({...option,source:supplier}))};
  });
  const aud = (minor:number|null)=>minor === null ? null : {minor,currency:"AUD" as const};
  return compareRetail(request,quotes).map(row=>({
    supplier:row.quote.supplier,status:row.status,rank:row.rank,reasons:row.reasons,
    total:aud(row.totalMinor),minimum:aud(row.orderMinor),service:row.option.service,
  }));
}

export type Draft = Analysis & {id:string;raw:string;version:number};
export interface ReviewState {
  version:number;
  revision:number;
  draft:Draft|null;
  entries:Entry[];
  decisions:{version:number;supplier:string;reason:string;time:string}[];
}
export function latest(entries:Entry[]):Record<string,Facts> {
  return Object.fromEntries(entries.map(item=>[item.supplierId,item.reviewed]));
}
