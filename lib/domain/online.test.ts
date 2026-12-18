import {test} from "node:test";
import assert from "node:assert/strict";
import {workspaceOwner,aiUnits} from "../projects/online.ts";
import {localOnly} from "../agent/http.ts";

test("线上只接受生产域名和浏览器工作区，拒绝跨站、预览和旧接口",t=>{
  const settings={VERCEL:"1",VERCEL_ENV:"production",VERCEL_PROJECT_PRODUCTION_URL:"quote.example"};
  for(const [key,value] of Object.entries(settings)){
    const before=process.env[key];
    t.after(()=>{if(before===undefined)delete process.env[key];else process.env[key]=before;});
    process.env[key]=value;
  }
  const key=crypto.randomUUID();
  const request=(extra:Record<string,string>={})=>new Request("https://quote.example/api/work",{
    method:"POST",headers:{host:"quote.example",origin:"https://quote.example","content-type":"application/json",
      "x-quotepilot-workspace":key,...extra}});
  const owner=workspaceOwner(request());
  assert.ok(owner && owner!==key);
  assert.equal(workspaceOwner(request()),owner);
  assert.notEqual(workspaceOwner(request({"x-quotepilot-workspace":crypto.randomUUID()})),owner);
  assert.throws(()=>workspaceOwner(request({origin:"https://other.example"})));
  assert.throws(()=>workspaceOwner(request({host:"localhost"})));
  assert.throws(()=>workspaceOwner(request({"x-quotepilot-workspace":""})));
  assert.equal(localOnly(request({host:"localhost",origin:"http://localhost"}))?.status,403);
  process.env.VERCEL_ENV="preview";
  assert.throws(()=>workspaceOwner(request()));
});
test("AI 限额按模型处理的供应商份数计算",()=>{
  assert.equal(aiUnits({action:"run",input:{title:"项目",brief:"需求",quotes:["A","","B"]}}),2);
  assert.equal(aiUnits({action:"reply",index:0,raw:"回函"}),1);
  assert.equal(aiUnits({action:"add",raw:"报价"}),1);
  assert.equal(aiUnits({action:"confirm"}),0);
});
