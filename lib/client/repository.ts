import { createExample, replyCases } from "../../fixtures/rfq-001.ts";
import type { ReplyCase } from "../../fixtures/rfq-001.ts";
import type { Draft, Project, Supplier, Version } from "../contracts/rfq.ts";
import { compare } from "../domain/assessment.ts";

export const storageKey = "quotepilot:demo:rfq-001:v2";
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
export function currentVersion(project: Project): Version {
  return project.versions[project.versions.length - 1];
}
export function load(storage: StorageLike): Project | null {
  const raw = storage.getItem(storageKey);
  return raw ? JSON.parse(raw) as Project : null;
}
export function save(storage: StorageLike, project: Project) {
  storage.setItem(storageKey, JSON.stringify(project));
  return project;
}
export function start(storage: StorageLike): Project {
  return load(storage) ?? reset(storage);
}
export function reset(storage: StorageLike): Project {
  return save(storage, createExample());
}
export function createDraft(project: Project, reply: ReplyCase = replyCases[0]): Draft {
  const version = currentVersion(project);
  if (version.number !== 1) throw new Error("请先重置为 V1，再体验另一封回函。");
  const original = version.quotes.find(quote => quote.supplier === "A")!;
  return {
    id: crypto.randomUUID(), projectId: project.instanceId, baseVersion: version.number,
    quote: { ...structuredClone(original), upgrade: reply.upgrade, warranty: reply.warranty },
    response: reply.response, initialUpgrade: reply.upgrade, initialWarranty: reply.warranty,
  };
}
export function previewQuotes(project: Project, draft: Draft) {
  return currentVersion(project).quotes.map(quote => quote.supplier === "A" ? draft.quote : quote);
}
export function validateDraft(draft: Draft) {
  const { upgrade, warranty } = draft.quote;
  if (upgrade !== null && (!Number.isSafeInteger(upgrade.minor) || upgrade.minor < 0)) throw new Error("请输入有效升级费。");
  if (warranty.months !== null && (!Number.isSafeInteger(warranty.months) || warranty.months < 0)) throw new Error("请输入有效质保月数。");
}
export function confirm(storage: StorageLike, draft: Draft): Project {
  const project = load(storage);
  if (!project || project.instanceId !== draft.projectId) throw new Error("示例已重置，请重新载入回函。");
  const version = currentVersion(project);
  if (project.versions.some(item => item.draftId === draft.id) || version.number !== draft.baseVersion) {
    throw new Error("当前版本已变化，请重新载入回函。");
  }
  validateDraft(draft);
  const edited = JSON.stringify(draft.quote.upgrade) !== JSON.stringify(draft.initialUpgrade) ||
    JSON.stringify(draft.quote.warranty) !== JSON.stringify(draft.initialWarranty);
  const quote = { ...draft.quote, sourceVersion: version.number + 1, evidence: [...draft.quote.evidence, draft.response] };
  return save(storage, {
    ...project,
    versions: [...project.versions, {
      number: version.number + 1, quotes: previewQuotes(project, { ...draft, quote }),
      review: "采购员审核 " + draft.response.source + "，" + (edited ? "人工修正提取字段并确认。" : "确认回函提取结果。") + "沿用其他报价条款。",
      timestamp: new Date().toISOString(), draftId: draft.id,
    }],
    selection: null,
  });
}
export function selectSupplier(storage: StorageLike, instanceId: string, baseVersion: number, supplier: Supplier, reason: string): Project {
  const project = load(storage);
  if (!project || project.instanceId !== instanceId || currentVersion(project).number !== baseVersion) throw new Error("当前版本已变化，请刷新后再选择。");
  const candidate = compare(currentVersion(project).quotes, project.requirement).find(item => item.supplier === supplier);
  if (candidate?.status !== "eligible" || !reason.trim()) throw new Error("请选择合格供应商并填写采购理由。");
  return save(storage, { ...project, selection: { version: baseVersion, supplier, reason: reason.trim() } });
}
