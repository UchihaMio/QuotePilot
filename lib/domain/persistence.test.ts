import assert from "node:assert/strict";
import { test } from "node:test";
import { analysisRequest, command, StateError, validateAction } from "../agent/actions.ts";
import { localOnly } from "../agent/http.ts";
import type { ReviewState } from "../agent/contract.ts";

const reviewed={
  company:"Example",model:"X",powerHp:10,fuel:"柴油",tradeTerm:"FOB Ningbo",
  currency:"USD",basePriceMinor:48000,standardMm:650,offeredMm:650,upgradeFeeMinor:0,
  moq:30,productionDays:25,warranty:{scope:"complete",months:18},
};
const entry={
  version:1,raw:"Example quote 1",supplierId:"B",changes:reviewed,merged:reviewed,reviewed,
  time:new Date().toISOString(),evidence:[],openIssues:[],conflicts:[],summary:"合格",emailDraft:"",
};
const draftId=crypto.randomUUID();
const empty:ReviewState={revision:0,version:0,entries:[],draft:null,decisions:[]};
const pending={...empty,revision:1,draft:{...entry,id:draftId,conflicts:["质保"]}};
const confirmed={...empty,revision:2,version:1,entries:[entry]};
test("分析请求不能替换服务端历史，跨站请求被阻止",()=>{
  const data={project:"RFQ-001",supplier:"B",raw:entry.raw,revision:0};
  assert.ok(analysisRequest.safeParse(data).success);
  assert.equal(analysisRequest.safeParse({...data,records:{}}).success,false);
  const req=new Request("http://localhost/api",{headers:{host:"localhost",origin:"https://example.org"}});
  assert.equal(localOnly(req)?.status,403);
});
test("确认校验草稿、并发版本、冲突核对和修订字段",()=>{
  const confirm=command.parse({action:"confirm",draftId,revision:1,reviewed,acknowledged:true});
  validateAction("RFQ-001",pending,confirm);
  for(const patch of [{draftId:crypto.randomUUID()},{revision:0},{acknowledged:false},{reviewed:{}}]){
    assert.throws(()=>validateAction("RFQ-001",pending,command.parse({...confirm,...patch})),StateError);
  }
  assert.throws(()=>validateAction("RFQ-001",confirmed,confirm),StateError);
});
test("仅可选择已确认的合格供应商",()=>{
  const decide=command.parse({action:"decide",supplier:"B",reason:"交期",revision:2});
  validateAction("RFQ-001",confirmed,decide);
  assert.throws(()=>validateAction("RFQ-001",confirmed,command.parse({...decide,supplier:"A"})),StateError);
  const late={...entry,reviewed:{...reviewed,productionDays:50}};
  assert.throws(()=>validateAction("RFQ-001",{...confirmed,entries:[late]},decide),StateError);
});
test("旧记录只可按连续版本导入对应的空项目",()=>{
  const action=command.parse({action:"import",revision:0,entries:[entry]});
  validateAction("RFQ-001",empty,action);
  assert.throws(()=>validateAction("RFQ-002",empty,action),StateError);
  assert.throws(()=>validateAction("RFQ-001",confirmed,{...action,revision:2}),StateError);
  assert.throws(()=>validateAction("RFQ-001",empty,command.parse({...action,entries:[entry,entry]})),StateError);
});
