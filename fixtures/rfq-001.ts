import type { Evidence, Money, Project, Quote, Requirement, Warranty } from "../lib/contracts/rfq.ts";

const usd = (minor: number): Money => ({ minor, currency: "USD" });
const cny = (minor: number): Money => ({ minor, currency: "CNY" });

export const requirement: Requirement = {
  id: "RFQ-001", product: "10 HP 柴油微耕机", quantity: 30, powerHp: 10, fuel: "柴油",
  attachmentMm: 650, maxProductionDays: 35, minWarrantyMonths: 12,
  budget: usd(1500000), tradeTerm: "FOB Ningbo", cnyPerUsd: 7,
};

const aEvidence: Evidence[] = [
  { source: "A-CAT", location: "A-V1.pdf · 第 2 页 · Equipment sheet", quote: "Compatible with both 500 mm and 650 mm rotary attachments.", fields: ["configuration"] },
  { source: "A-V1", location: "第 1 页 · BASE PACKAGE AND OPTION", quote: "USD 390 per unit including the standard 500 mm rotary attachment.\nUpgrade to 650 mm for an additional USD 85 per unit.\nThe upgrade replaces the standard attachment. Each machine ships with one attachment.", fields: ["price", "configuration"] },
  { source: "A-V1", location: "第 1 页 · 商业条款", quote: "Minimum order 30 units\nDelivery terms FOB Ningbo, China\nProduction time 30 calendar days from order confirmation", fields: ["quantity", "terms", "production"] },
];

export const clarification = "Please confirm the warranty period for the complete machine and whether you can reduce the 650 mm upgrade charge for 30 units.";
export interface ReplyCase {
  id: string;
  label: string;
  response: Evidence;
  upgrade: Money;
  warranty: Warranty;
}

const replyCase = (id: string, label: string, quote: string, upgrade: number, scope: Warranty["scope"]): ReplyCase => ({
  id, label, response: { source: id, location: "供应商回函 · 正文", quote, fields: ["price", "warranty"] },
  upgrade: usd(upgrade), warranty: { scope, months: 12 },
});

export const replyCases = [
  replyCase("A-V2", "正式模拟回函", "We confirm a 12-month warranty for the complete machine. For your order of 30 units, we can reduce the upgrade charge for the 650 mm rotary attachment from USD 85 to USD 50 per unit. All other terms remain unchanged.", 5000, "complete"),
  replyCase("A-R1", "仅确认发动机质保", "The engine carries a 12-month warranty. I still need to check coverage for the rest of the machine. The 650 mm upgrade is now USD 50 per unit for your lot of 30. Other terms remain unchanged.", 5000, "engine"),
  replyCase("A-R2", "升级费更正为 USD 90", "We confirm 12 months of warranty for the complete machine. Our earlier upgrade charge was incorrect. Please replace USD 85 with USD 90 per unit for the 650 mm option on all 30 machines. All other terms remain unchanged.", 9000, "complete"),
  replyCase("A-R3", "升级费保持原价", "We can offer a 12-month warranty on the complete machine. We are keeping the original price for the 650 mm upgrade. All other terms remain unchanged.", 8500, "complete"),
];

const common = { sourceVersion: 1, powerHp: 10, fuel: "柴油", tradeTerm: "FOB Ningbo", standardMm: 650, offeredMm: 650, moq: 30 };
const quotes: Quote[] = [
  { ...common, supplier: "A", company: "Fieldstone Equipment", model: "FS-10D", unitPrice: usd(39000), standardMm: 500, upgrade: usd(8500), productionDays: 30, warranty: { scope: "unknown", months: null }, evidence: aEvidence },
  { ...common, supplier: "B", company: "Bracken Works", model: "BW10", unitPrice: usd(48000), upgrade: usd(0), productionDays: 25, warranty: { scope: "complete", months: 18 }, evidence: [
    { source: "B-V1", location: "报价邮件 · 正文", quote: "We can offer 30 sets of our BW10 walk-behind tiller at USD 480 per set,\nFOB Ningbo. This is our minimum run of 30. The price includes the 10 HP\ndiesel power unit and one 650 mm rotary attachment. There is no separate\nattachment charge.", fields: ["price", "configuration", "quantity", "terms"] },
    { source: "B-V1", location: "报价邮件 · 正文", quote: "Production takes 25 calendar days from order confirmation. Our warranty\ncovers the complete machine for 18 months, including the attachment.", fields: ["production", "warranty"] },
  ] },
  { ...common, supplier: "C", company: "Cedarline Machinery", model: "CL-10", unitPrice: cny(315000), upgrade: cny(0), moq: 50, productionDays: 30, warranty: { scope: "complete", months: 12 }, tiers: [
    { minimum: 50, maximum: 99, price: cny(315000) }, { minimum: 100, maximum: null, price: cny(299000) },
  ], evidence: [
    { source: "C-V1", location: "报价邮件 · 正文", quote: "Our factory requires a\nminimum of 50 sets per order and cannot make an exception for this run.", fields: ["quantity"] },
    { source: "C-V1", location: "报价邮件 · 阶梯报价", quote: "CL-10 | 10 HP diesel walk-behind tiller with 650 mm rotary attachment\n50 to 99 sets    CNY 3,150 per complete set\n100+ sets        CNY 2,990 per complete set\nFOB Ningbo. Prices include the attachment.", fields: ["price", "configuration", "terms"] },
    { source: "C-V1", location: "报价邮件 · 正文", quote: "Allow 30 calendar days for production after order confirmation.\nThe complete machine carries a 12-month warranty.", fields: ["production", "warranty"] },
  ] },
  { ...common, supplier: "D", company: "Driftwood Tools", model: "DT10", unitPrice: usd(45000), upgrade: usd(0), productionDays: 50, warranty: { scope: "complete", months: 12 }, evidence: [
    { source: "D-V1", location: "报价邮件 · 正文", quote: "We can take the requested 30 units, which is also our minimum order.\nThe DT10 is a 10 HP diesel walk-behind tiller. At USD 450 per machine\nFOB Ningbo, the package includes the 650 mm rotary attachment.", fields: ["quantity", "price", "terms", "configuration"] },
    { source: "D-V1", location: "报价邮件 · 正文", quote: "We used to quote 30 days for this model. With the current factory backlog,\nproduction for this order will take 50 calendar days from confirmation.\nOur standard 12-month warranty covers the complete machine.", fields: ["production", "warranty"] },
  ] },
];

export function createExample(): Project {
  return structuredClone({
    instanceId: crypto.randomUUID(),
    requirement,
    versions: [{ number: 1, quotes, review: "人工审核初次提取的四家报价；A 整机质保标记待澄清。", timestamp: new Date().toISOString() }],
    selection: null,
  });
}
