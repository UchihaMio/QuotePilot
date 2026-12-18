import assert from "node:assert/strict";
import { test } from "node:test";
import { analyze, input } from "../agent/analyze.ts";
import { evaluate, mergeFacts } from "../agent/contract.ts";
import { quotes, responses } from "../../fixtures/rfq-002.ts";

const payload = input.parse({
  project:"RFQ-001",supplier:"B",version:1,records:{B:{company:"Bracken"},A:{company:"Competitor"}},
  raw:"Production takes 25 calendar days.",
});
const patch = {
  supplierId:"B", changes:{productionDays:25}, openIssues:[],conflicts:[],
  evidence:[{field:"productionDays",location:"body",quote:"Production takes 25 calendar days."}],
};
test("两阶段只传当前供应商及必要采购要求，合并已审核值",async()=>{
  let calls = 0;
  const result = await analyze(payload,async(_,data)=>{
    assert.doesNotMatch(JSON.stringify(data),/Competitor|budget|A-V2/);
    return calls++ ? {summary:"生产周期 25 天",emailDraft:""} : patch;
  });
  assert.equal(calls,2);
  assert.deepEqual(result.merged,{company:"Bracken",productionDays:25});
});
test("缺失引文、伪造证据、错误类型和供应商均拒绝",async()=>{
  for (const invalid of [{evidence:[]},{evidence:[{...patch.evidence[0],quote:"50 days"}]},
    {changes:{productionDays:"25"}},{supplierId:"C"},{changes:{rank:1}}]) {
    await assert.rejects(analyze(payload,async()=>({...patch,...invalid})));
  }
});
test("消费品模型输入复用确定性规则，保留普通配送",()=>{
  const data = quotes.map(({supplier,shipping,...quote})=>[supplier,{
    ...quote,currency:"AUD",shipping:shipping.map(({source,...option})=>option),
  }]);
  const records = Object.fromEntries(data);
  const {source,...priority} = responses[0];
  records.A = mergeFacts(records.A,{shipping:[priority]});
  assert.equal(records.A.shipping.length,2);
  const results = evaluate("RFQ-002",records);
  assert.deepEqual(results.map(row=>row.rank),[1,2,null]);
  assert.equal(results[0].total?.minor,948000);
});
