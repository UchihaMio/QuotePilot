import assert from "node:assert/strict";
import { test } from "node:test";
import { createExample, replyCases } from "../../fixtures/rfq-001.ts";
import { assess, compare, money } from "./assessment.ts";

test("初次报价：B 唯一合格，C 最小订单独立展示，D 超期", () => {
  const project = createExample();
  const [a, b, c, d] = compare(project.versions[0].quotes, project.requirement);
  assert.equal(a.totalUsd?.minor, 1425000);
  assert.equal(a.status, "needs_clarification");
  assert.equal(b.totalUsd?.minor, 1440000);
  assert.equal(b.rank, 1);
  assert.equal(c.totalUsd, null);
  assert.equal(c.orderTotalUsd?.minor, 2250000);
  assert.equal(c.orderQuantity, 50);
  assert.equal(c.rank, null);
  assert.equal(d.totalUsd?.minor, 1350000);
  assert.match(d.reasons[0], /15 天/);
  assert.equal(d.status, "ineligible");
});

test("先按可订数量选阶梯、再按订单换算，MOQ 不是倍数", () => {
  const project = createExample();
  const c = project.versions[0].quotes[2];
  const quantity = 101;
  const assessment = assess(c, { ...project.requirement, quantity, budget: money(99999999) });
  assert.equal(assessment.orderQuantity, 101);
  assert.equal(assessment.totalUsd?.minor, Math.round(299000 * 101 / 7));
});

test("主回函及三个互斥分支", () => {
  const project = createExample();
  const quotes = project.versions[0].quotes;
  const expected = [
    [1320000, "eligible", 1, 2],
    [1320000, "needs_clarification", null, 1],
    [1440000, "eligible", 1, 1],
    [1425000, "eligible", 1, 2],
  ];
  replyCases.forEach((reply, index) => {
    const [a, b] = compare([{ ...quotes[0], upgrade: reply.upgrade, warranty: reply.warranty }, ...quotes.slice(1)], project.requirement);
    assert.deepEqual([a.totalUsd?.minor, a.status, a.rank, b.rank], expected[index]);
  });
});

test("明确拒绝整机质保优先不合格，附件已含不重复计费", () => {
  const project = createExample();
  const b = project.versions[0].quotes[1];
  const result = assess({ ...b, upgrade: money(10000), warranty: { scope: "refused", months: null } }, project.requirement);
  assert.equal(result.totalUsd?.minor, 1440000);
  assert.equal(result.status, "ineligible");
});
