import type { RetailQuote, RetailRequest, RetailResult, ShippingOption } from "../contracts/retail.ts";

export function mergeDelivery(quotes: RetailQuote[], supplier: string, change: ShippingOption) {
  return quotes.map(quote => {
    if (quote.supplier !== supplier) return quote;
    const retained = quote.shipping.filter(option => option.service !== change.service);
    return { ...quote, shipping: [...retained, change] };
  });
}

export function assessDelivery(request: RetailRequest, quote: RetailQuote, option: ShippingOption): RetailResult {
  const hard: string[] = [];
  const missing: string[] = [];
  const size = quote.setsPerPriceUnit;
  const minimum = quote.minOrderQty * (quote.minOrderUnit === "pack" ? size : 1);
  const required = Math.max(request.quantity, minimum);
  const orderSets = quote.wholePacksOnly ? Math.ceil(required / size) * size : required;
  const units = orderSets / size;
  if (minimum > request.quantity) hard.push("最低起订量超过需求");
  if (quote.wholePacksOnly && request.quantity % size) hard.push("需求量无法整包订购");
  if (quote.sku !== request.sku) hard.push("SKU 不符");
  if (request.matchingEnvelopeRequired && !quote.includesEnvelope) {
    (quote.includesEnvelope === null ? missing : hard).push("配套信封" + (quote.includesEnvelope === null ? "待确认" : "未包含"));
  }
  if (quote.taxBasis !== "exGST") missing.push("未税报价待确认");
  if (quote.freightIncluded === null) missing.push("运费范围待确认");
  const tier = quote.tiers?.filter(t => t.minimumSets <= orderSets)
    .sort((a,b) => b.minimumSets - a.minimumSets)[0];
  const price = quote.tiers ? tier?.priceMinor : quote.priceMinor;
  const fee = option.extraPerOrderMinor;
  let orderMinor = null;
  if (price === undefined || quote.setupFeeMinor === null || fee === null ||
      quote.freightIncluded === null || quote.taxBasis !== "exGST") {
    missing.push("完整费用待确认");
  } else {
    orderMinor = Math.round(orderSets * price / size) + quote.setupFeeMinor + fee;
    if (orderMinor > request.budget.minor) hard.push("超过预算");
  }
  if (option.quantitySets !== orderSets) missing.push("承诺数量与订单不符");
  if (option.destination !== request.destination) hard.push("到仓地点不符");
  if (request.singleDelivery && option.singleShipment === false) hard.push("分批配送");
  if (request.singleDelivery && option.singleShipment === null) missing.push("整批配送待确认");
  if (!option.committedArrivalDate) missing.push("到仓日期待承诺");
  else if (option.committedArrivalDate > request.requiredArrivalDate) hard.push("到仓超期");
  return {
    quote, option, orderSets, units, orderMinor, totalMinor: orderSets === request.quantity ? orderMinor : null,
    status: hard.length ? "ineligible" : missing.length ? "needs_clarification" : "eligible",
    reasons: [...hard, ...missing], rank: null,
  };
}

export function compareRetail(request: RetailRequest, quotes: RetailQuote[]) {
  const results = quotes.map(quote => {
    const choices = quote.shipping.map(option => assessDelivery(request, quote, option));
    const qualified = choices.filter(row => row.status === "eligible");
    return qualified.sort((a,b) => a.totalMinor! - b.totalMinor!)[0]
      ?? choices.find(row => row.status === "needs_clarification") ?? choices[0];
  });
  const eligible = results.filter(row => row.status === "eligible");
  for (const row of eligible) {
    row.rank = 1 + eligible.filter(other => other.totalMinor! < row.totalMinor!).length;
  }
  return results;
}
