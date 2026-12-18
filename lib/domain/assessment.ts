import type { Assessment, Currency, Money, Quote, Requirement, Warranty } from "../contracts/rfq.ts";

export function money(minor: number, currency: Money["currency"] = "USD"): Money {
  return { minor, currency };
}
export function formatMoney(value: Money<Currency> | null): string {
  if (!value) return "—";
  return value.currency + " " + (value.minor / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
}
export function warrantyLabel(warranty: Warranty): string {
  if (warranty.scope === "refused") return "明确不保整机";
  if (warranty.scope === "engine") return "发动机 " + (warranty.months ?? "未知") + " 个月";
  if (warranty.scope === "complete" && warranty.months !== null) return warranty.months + " 个月";
  return "待确认";
}
export function applicablePrice(quote: Quote, quantity: number): Money | null {
  if (!quote.tiers) return quote.unitPrice;
  return quote.tiers.find(tier => quantity >= tier.minimum && (tier.maximum === null || quantity <= tier.maximum))?.price ?? null;
}
function usdMinor(value: Money, requirement: Requirement): number {
  return value.currency === "USD" ? value.minor : value.minor / requirement.cnyPerUsd;
}
export function assess(quote: Quote, requirement: Requirement): Assessment {
  const hard: string[] = [];
  const missing: string[] = [];
  const orderQuantity = Math.max(quote.moq, requirement.quantity);
  if (orderQuantity > requirement.quantity) hard.push("MOQ " + quote.moq + " 台，本次 " + requirement.quantity + " 台不可订");
  if (quote.powerHp !== requirement.powerHp || quote.fuel !== requirement.fuel) hard.push("动力规格不符");
  if (quote.tradeTerm !== requirement.tradeTerm) hard.push("贸易条款不符");
  if (quote.offeredMm < requirement.attachmentMm) hard.push("附件宽度不足");
  if (quote.productionDays > requirement.maxProductionDays) hard.push("生产周期超期 " + (quote.productionDays - requirement.maxProductionDays) + " 天");
  const upgrade = quote.standardMm >= requirement.attachmentMm ? money(0, quote.unitPrice.currency) : quote.upgrade;
  const price = applicablePrice(quote, orderQuantity);
  let totalUsd: Money | null = null;
  let orderTotalUsd: Money | null = null;
  let comparableUnitUsd: Money | null = null;
  if (upgrade === null || price === null) {
    missing.push(upgrade === null ? "升级费待确认" : "适用阶梯价格待确认");
  } else {
    const unit = usdMinor(price, requirement) + usdMinor(upgrade, requirement);
    comparableUnitUsd = money(Math.round(unit));
    orderTotalUsd = money(Math.round(unit * orderQuantity));
    if (orderQuantity === requirement.quantity) totalUsd = orderTotalUsd;
    if (orderTotalUsd.minor > requirement.budget.minor) hard.push("超过总预算 " + formatMoney(money(orderTotalUsd.minor - requirement.budget.minor)));
  }
  if (quote.warranty.scope === "refused") {
    hard.push("明确不提供整机质保");
  } else if (quote.warranty.scope !== "complete" || quote.warranty.months === null) {
    missing.push(quote.warranty.scope === "engine" ? "仅确认发动机质保，整机质保待确认" : "整机质保待确认");
  } else if (quote.warranty.months < requirement.minWarrantyMonths) {
    hard.push("整机质保少 " + (requirement.minWarrantyMonths - quote.warranty.months) + " 个月");
  }
  return {
    supplier: quote.supplier, orderQuantity, comparableUnitUsd, totalUsd, orderTotalUsd,
    status: hard.length ? "ineligible" : missing.length ? "needs_clarification" : "eligible",
    reasons: [...hard, ...missing], rank: null,
  };
}
export function compare(quotes: Quote[], requirement: Requirement): Assessment[] {
  const assessments = quotes.map(quote => assess(quote, requirement));
  const eligible = assessments.filter(item => item.status === "eligible" && item.totalUsd !== null)
    .sort((a, b) => a.totalUsd!.minor - b.totalUsd!.minor);
  eligible.forEach((item, index) => {
    item.rank = index > 0 && item.totalUsd!.minor === eligible[index - 1].totalUsd!.minor ? eligible[index - 1].rank : index + 1;
  });
  return assessments;
}
