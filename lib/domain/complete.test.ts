import { test } from "node:test";
import assert from "node:assert/strict";
import { complete } from "../agent/complete.ts";

test("评审使用 Flash 高强度思考，仅解析最终 JSON",async t=>{
  const previous=process.env.DEEPSEEK_MODEL;
  delete process.env.DEEPSEEK_MODEL;
  t.after(()=>{if(previous!==undefined)process.env.DEEPSEEK_MODEL=previous;});
  t.mock.method(globalThis,"fetch",async (_url:string,init:RequestInit)=>{
    const body=JSON.parse(String(init.body));
    assert.equal(body.model,"deepseek-flash");
    assert.deepEqual(body.thinking,{type:"enabled"});
    assert.equal(body.reasoning_effort,"high");
    assert.equal(body.response_format.type,"json_object");
    return Response.json({choices:[{finish_reason:"stop",message:{
      reasoning_content:"模拟中间内容",content:'{"ok":true}',
    }}]});
  });
  assert.deepEqual(await complete("只返回 JSON",{}),{ok:true});
});
