import assert from "node:assert/strict";
import { test } from "node:test";
import { quotes, request, responses } from "../../fixtures/rfq-002.ts";
import { assessDelivery } from "./retail.ts";
import { retailResults, initialRetail, confirmRetail, decideRetail, writeRetail } from "../client/retail.ts";
import { start, load } from "../client/repository.ts";

test("整包计价、一次性制版费、最小订单和到仓承诺", () => {
  const [a,b,c] = retailResults();
  assert.equal(a.totalMinor,924000);
  assert.equal(a.status,"needs_clarification");
  assert.equal(b.units,500);
  assert.equal(b.totalMinor,972000);
  assert.equal(b.rank,1);
  assert.equal(c.totalMinor,null);
  assert.equal(c.orderMinor,1020000);
  assert.equal(c.status,"ineligible");
});

test("配送承诺和加价绑定，同一 V1 的四种互斥回函", () => {
  const expected = [
    [948000,"eligible",1,2],
    [924000,"needs_clarification",null,1],
    [972000,"eligible",1,1],
    [924000,"ineligible",null,1],
  ];
  responses.forEach((change,index) => {
    const [a,b] = retailResults(change);
    assert.deepEqual([a.totalMinor,a.status,a.rank,b.rank],expected[index]);
  });
  const [a] = retailResults(responses[0]);
  assert.equal(a.quote.shipping.length,2);
  assert.equal(a.quote.shipping[0].committedArrivalDate,null);
  assert.equal(a.option.service,"priority");
  assert.equal(retailResults()[0].quote.shipping.length,1);
});

test("数量、费用未知、阶梯边界及明确分批", () => {
  const [,b,c] = quotes;
  const partial = assessDelivery({...request,quantity:12001}, b,b.shipping[0]);
  assert.equal(partial.totalMinor,null);
  assert.equal(partial.orderSets,12024);
  assert.equal(assessDelivery(request,b,{...b.shipping[0],singleShipment:false}).status,"ineligible");
  assert.equal(assessDelivery(request,b,{...b.shipping[0],extraPerOrderMinor:null}).status,"needs_clarification");
  assert.equal(assessDelivery({...request,quantity:30000},c,c.shipping[0]).orderMinor,1830000);
});

test("独立实例、过期写入保护、选择和重置隔离", () => {
  const data = new Map<string,string>();
  const storage = {
    getItem: (key:string) => data.get(key) ?? null,
    setItem: (key:string,value:string) => { data.set(key,value); },
    removeItem: (key:string) => { data.delete(key); },
  };
  const machinery = start(storage);
  const first = writeRetail(storage,undefined,initialRetail());
  const next = writeRetail(storage,first.revision,confirmRetail(first,responses[0]));
  assert.throws(() => writeRetail(storage,first.revision,first));
  assert.throws(() => confirmRetail(next,responses[1]));
  assert.throws(() => decideRetail(next,"C","单价低"));
  assert.equal(decideRetail(next,"B","提前到仓").decision?.version,2);
  writeRetail(storage,next.revision,initialRetail());
  assert.deepEqual(load(storage),machinery);
});
