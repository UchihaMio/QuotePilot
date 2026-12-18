import { quotes, request, responses } from "../../fixtures/rfq-002.ts";
import { compareRetail, mergeDelivery } from "../domain/retail.ts";
import type { ShippingOption } from "../contracts/retail.ts";
import type { StorageLike } from "./repository.ts";

export const retailKey = "quotepilot:demo:rfq-002:v1";
export interface RetailState {
  revision: string;
  started: string;
  update?: { change: ShippingOption; confirmed: string; edited: boolean };
  decision?: { supplier: string; reason: string; version: number };
}
export function initialRetail(): RetailState {
  return { revision: crypto.randomUUID(), started: new Date().toISOString() };
}
export function retailResults(change?: ShippingOption) {
  return compareRetail(request, change ? mergeDelivery(quotes, "A", change) : quotes);
}
export function readRetail(storage: StorageLike): RetailState | null {
  const raw = storage.getItem(retailKey);
  return raw ? JSON.parse(raw) : null;
}
export function writeRetail(storage: StorageLike, expected: string | undefined, next: RetailState) {
  if (readRetail(storage)?.revision !== expected) throw new Error("其他窗口已更新项目，请刷新后重新审核。");
  const saved = { ...next, revision: crypto.randomUUID() };
  storage.setItem(retailKey, JSON.stringify(saved));
  return saved;
}
export function confirmRetail(state: RetailState, change: ShippingOption): RetailState {
  const original = responses.find(item => item.source === change.source);
  if (state.update || !original) throw new Error("请从已审核的 V1 载入一封回函。");
  const fee = change.extraPerOrderMinor;
  if (fee !== null && (!Number.isSafeInteger(fee) || fee < 0)) throw new Error("运费须为有效的非负金额。");
  const edited = JSON.stringify(original) !== JSON.stringify(change);
  return { ...state, decision: undefined, update: { change, edited, confirmed: new Date().toISOString() } };
}
export function decideRetail(state: RetailState, supplier: string, reason: string): RetailState {
  const selected = retailResults(state.update?.change).find(row => row.quote.supplier === supplier);
  if (!selected?.rank || !reason.trim()) throw new Error("请选择合格供应商并填写理由。");
  return { ...state, decision: { supplier, reason: reason.trim(), version: state.update ? 2 : 1 } };
}
