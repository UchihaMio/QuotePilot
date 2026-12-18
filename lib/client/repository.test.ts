import assert from "node:assert/strict";
import { test } from "node:test";
import { replyCases } from "../../fixtures/rfq-001.ts";
import { compare, money } from "../domain/assessment.ts";
import { confirm, createDraft, currentVersion, load, previewQuotes, reset, selectSupplier, start } from "./repository.ts";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem(key: string) { return data.get(key) ?? null; },
    setItem(key: string, value: string) { data.set(key, value); },
    removeItem(key: string) { data.delete(key); },
  };
}

test("取消预览、确认后刷新、保留两版、重复确认被拒绝", () => {
  const storage = memoryStorage();
  const initial = start(storage);
  const canceled = createDraft(initial);
  assert.equal(compare(previewQuotes(initial, canceled), initial.requirement)[0].totalUsd?.minor, 1320000);
  assert.deepEqual(load(storage), initial);
  const draft = createDraft(initial);
  const confirmed = confirm(storage, draft);
  assert.equal(currentVersion(confirmed).number, 2);
  assert.deepEqual(confirmed.versions[0], initial.versions[0]);
  assert.equal(compare(currentVersion(confirmed).quotes, confirmed.requirement)[0].rank, 1);
  assert.deepEqual(start(storage), confirmed);
  assert.throws(() => confirm(storage, draft), /版本已变化/);
  assert.throws(() => confirm(storage, canceled), /版本已变化/);
  const final = selectSupplier(storage, confirmed.instanceId, 2, "B", "生产更快且质保更长");
  assert.equal(final.selection?.supplier, "B");
  assert.deepEqual(load(storage), final);
  assert.throws(() => selectSupplier(storage, final.instanceId, 2, "C", "低价"), /合格供应商/);
});

test("人工修改、并列、审核证据及重置隔离", () => {
  const storage = memoryStorage();
  storage.setItem("other-project", "preserve");
  const initial = start(storage);
  const stale = createDraft(initial);
  const fresh = reset(storage);
  assert.throws(() => confirm(storage, stale), /已重置/);
  const draft = createDraft(fresh, replyCases[0]);
  draft.quote = { ...draft.quote, upgrade: money(9000) };
  const next = confirm(storage, draft);
  const [a, b] = compare(currentVersion(next).quotes, next.requirement);
  assert.equal(a.rank, 1);
  assert.equal(b.rank, 1);
  assert.match(currentVersion(next).review, /人工修正/);
  assert.equal(currentVersion(next).quotes[0].evidence.at(-1)?.source, "A-V2");
  assert.equal(reset(storage).versions.length, 1);
  assert.equal(storage.getItem("other-project"), "preserve");
});

test("发动机质保不能关闭整机问题", () => {
  const storage = memoryStorage();
  const initial = start(storage);
  const next = confirm(storage, createDraft(initial, replyCases[1]));
  const [a, b] = compare(currentVersion(next).quotes, next.requirement);
  assert.equal(a.status, "needs_clarification");
  assert.equal(b.rank, 1);
});
