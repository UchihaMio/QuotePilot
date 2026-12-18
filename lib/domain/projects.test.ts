import {test} from "node:test";
import assert from "node:assert/strict";
import {reviewer} from "../projects/analyze.ts";
import {purchaseHistory} from "../../scripts/purchase-history.ts";
import {advance,orderedOffers,mutation,copyProject,changes,compare,recommendation,status,summary,total,workspaceDocument,type Project,type Finding} from "../projects/model.ts";

const a:Finding={
  name:"Paper Mill",currency:"AUD",units:10,unitMinor:1500,extrasMinor:1000,
  terms:"含配送",questions:[],failures:[],evidence:["AUD 15 per set"],email:"",
};
const input={title:"test",brief:"10 sets",quotes:["AUD 15 per set","other quote"]};

function empty():Project{
  return {...input,id:crypto.randomUUID(),updated:"",revision:0,rounds:[],deliveries:{},pending:null};
}
test("报价按订单加收一次性费用，未知金额、硬失败、并列及跨币种分开处理",()=>{
  assert.equal(total(a),16000);
  assert.equal(status({...a,extrasMinor:null}),"needs_clarification");
  assert.equal(status({...a,questions:["交期?"],failures:["超预算"]}),"ineligible");
  assert.equal(compare([a,{...a,name:"B"}]).winners.length,2);
  assert.equal(compare([a,{...a,currency:"USD"}]).winners.length,0);
});
test("报价逐家隔离，补充回函只能引用该家原文，新邮件要有引文",async()=>{
  const calls:string[][]=[];
  const collect=async (_:string,docs:string[])=>{calls.push(docs);return a;};
  const p=await advance(empty(),{action:"run",input},collect);
  const confirmed=await advance(p,{action:"confirm"},collect);
  await advance(confirmed,{action:"reply",index:0,raw:"now AUD 14"},collect);
  assert.deepEqual(calls,[[input.quotes[0]],[input.quotes[1]],[input.quotes[0],"now AUD 14"]]);
  const assess=reviewer(async()=>a);
  await assert.rejects(assess(input.brief,["invented"]),/引文/);
  await assert.rejects(assess(input.brief,[input.quotes[0],"new reply"],a),/引文/);
  assert.deepEqual(await assess(input.brief,[input.quotes[0]]),a);
});
test("两份历史项目均含原文、完整首轮、澄清信与复审，不预填采购决定",()=>{
  const [machine,cards]=purchaseHistory();
  assert.equal(machine.quotes.length,8);
  assert.equal(cards.quotes.length,8);
  assert.ok(machine.attachments?.[0].pdfBase64.startsWith("JVBER"));
  for(const p of [machine,cards]){
    assert.equal(p.rounds.length,2);
    assert.equal(p.rounds[0].results.length,p.quotes.length);
    assert.ok(p.rounds[0].results[0].email.includes("Subject:"));
    assert.ok(p.rounds[1].update?.raw.includes("Subject:"));
    assert.equal(summary(p).step,"待澄清");
    assert.deepEqual(p.deliveries,{});
    assert.deepEqual(workspaceDocument(p).meta,summary(p));
    assert.equal(total(p.rounds[1].results[2]),null);
    assert.equal(status(p.rounds[1].results[2]),"ineligible");
    assert.equal(status(p.rounds[0].results[0]),"needs_clarification");
    assert.equal(compare(p.rounds[1].results).winners[0].name,p.rounds[1].results[0].name);
  }
  assert.match(changes(machine).join(""),/Bracken Works 变为 Fieldstone Equipment/);
  assert.match(recommendation(machine,0,"优先成本"),/1,050/);
  assert.match(recommendation(machine,0,"优先成本"),/1,200/);
  assert.equal(total(cards.rounds[1].results[0]),948000);
  assert.match(recommendation(cards,0,"优先成本"),/增加 AUD 240/);
  assert.match(recommendation(cards,0,"优先成本"),/低 AUD 240|高 AUD 240/);
});
test("普通项目操作可继续处理历史项目任一家供应商，保留原轮次和未选供应商",async()=>{
  const [p]=purchaseHistory();
  const assess=async (_:string,docs:string[],prior?:Finding)=>{
    assert.deepEqual(docs,[p.quotes[1],"new terms"]);
    return {...prior!,unitMinor:43500};
  };
  const next=await advance(p,{action:"reply",index:1,raw:"new terms"},assess);
  assert.equal(summary(next).step,"待审核");
  assert.throws(()=>recommendation(next,1,"先选"),/核对/);
  assert.deepEqual((await advance(next,{action:"cancel"},assess)).rounds,p.rounds);
  const confirmed=await advance(next,{action:"confirm"},assess);
  assert.equal(confirmed.rounds.length,3);
  assert.deepEqual(confirmed.rounds[2].results[0],p.rounds[1].results[0]);
  const result=await advance(confirmed,{action:"deliver",choice:1,reason:"交期更短"},assess);
  assert.match(result.deliveries[3].text,/选择 Bracken Works/);
  assert.equal(summary(result).step,"已交付");
});
test("无合格报价可以暂缓采购，新一轮不沿用上次的决定",async()=>{
  const assess=async()=>({...a,failures:["交期超时"]});
  let p=await advance(empty(),{action:"run",input},assess);
  p=await advance(p,{action:"confirm"},assess);
  p=await advance(p,{action:"deliver",choice:-1,reason:"超期"},assess);
  assert.match(p.deliveries[1].text,/暂缓采购/);
  p=await advance(p,{action:"reply",index:1,raw:"revised delivery"},assess);
  p=await advance(p,{action:"confirm"},assess);
  assert.equal(summary(p).step,"待决策");
  assert.ok(p.deliveries[1]);
  assert.equal(p.deliveries[2],undefined);
});
test("新增供应商独立分析，预览可取消，确认后支持回函且不会重复提交原文",async()=>{
  const [p]=purchaseHistory();
  const docs:string[][]=[];
  const assess=async (_:string,text:string[])=>{docs.push(text);return a;};
  const next=await advance(p,{action:"add",raw:"Acme quote"},assess);
  assert.equal(next.quotes.length,8);
  assert.equal(next.pending?.results.length,9);
  assert.match(changes(next).join(""),/新增供应商/);
  const cancelled=await advance(next,{action:"cancel"},assess);
  assert.deepEqual(cancelled.quotes,p.quotes);
  const confirmed=await advance(next,{action:"confirm"},assess);
  assert.equal(confirmed.quotes[8],"Acme quote");
  assert.equal(confirmed.rounds[1].results.length,8);
  await advance(confirmed,{action:"reply",index:8,raw:"new delivery"},assess);
  assert.deepEqual(docs,[["Acme quote"],["Acme quote","new delivery"]]);
  await assert.rejects(advance(confirmed,{action:"add",raw:"Acme quote"},assess),/已录入/);
  await assert.rejects(advance(confirmed,{action:"add",raw:"different terms"},assess),/已存在/);
});
test("复制起点不泄露未来回函、采购决定和后加入的供应商，完整副本独立",async()=>{
  const [source]=purchaseHistory();
  const assess=async()=>a;
  const p=await advance(await advance(source,{action:"add",raw:"Later vendor"},assess),{action:"confirm"},assess);
  const final=await advance(p,{action:"deliver",choice:1,reason:"交期优先"},assess);
  for(const stage of ["brief","quotes",1,2,3,"current"] as const){
    const c=copyProject(final,"副本",stage);
    assert.notEqual(c.id,final.id);
    assert.equal(c.revision,0);
    assert.equal(c.rounds.length,typeof stage==="number"?stage:stage==="current"?3:0);
    assert.equal(c.quotes.length,stage==="brief"?1:stage===3||stage==="current"?9:8);
    if(stage==="brief"){assert.deepEqual(c.quotes,[""]);assert.equal(c.attachments?.length,0);}
    if(c.rounds.length<2) assert.ok(!JSON.stringify(c).includes("from USD 85 to USD 50"));
    if(c.rounds.length<3) assert.ok(!JSON.stringify(c).includes("Later vendor"));
    assert.equal(Boolean(c.deliveries[3]),stage==="current");
    c.quotes[0]="changed";
    assert.notEqual(final.quotes[0],"changed");
  }
  assert.throws(()=>copyProject(final,"bad",4),/找不到/);
});
test("八家报价可重新提交，英文明细保留引文，邮件使用中文",async()=>{
  const {intake}=await import("../projects/model.ts");
  for(const p of purchaseHistory()){
    const {title,brief,quotes}=p;
    assert.ok(intake.safeParse({title,brief,quotes}).success);
    assert.equal(new Set(p.rounds[0].results.map(r=>r.name)).size,8);
    assert.equal(compare(p.rounds[0].results).winners[0].name,p.rounds[0].results[1].name);
  }
  const check=reviewer(async()=>({...a,questions:["能否保证到仓日期？"],email:"Please confirm delivery."}));
  const result=await check("采购",["AUD 15 per set"]);
  assert.match(result.email,/能否保证到仓日期/);
  assert.deepEqual(result.evidence,a.evidence);
});
test("按币种和含附加费的总价排序，同价保留原顺序，无可比总价置后，原始索引不变",()=>{
  const rows=[a,{...a,unitMinor:null},{...a,unitMinor:100,currency:"USD"},
    {...a,unitMinor:1400,extrasMinor:3000},{...a,minimumUnits:20},
    {...a,unitMinor:1200,failures:["交期不合格"]},{...a,name:"同价"}];
  const original=structuredClone(rows);
  const sorted=orderedOffers(rows);
  assert.deepEqual(sorted.map(r=>r.index),[5,0,6,3,2,1,4]);
  assert.deepEqual(rows,original);
  assert.ok(sorted.every(({index,offer})=>offer===rows[index]));
  assert.equal(compare([a,{...a,currency:"CNY",questions:["交期？"]},
    {...a,name:"低价",unitMinor:1300,questions:["质保？"]}]).waiting[0].name,"低价");
});
test("两轮后继续新增第九家、确认采购建议、追加两次回函，各轮独立保留",async()=>{
  const [source]=purchaseHistory();
  const assess=async()=>a;
  let p=await advance(source,{action:"add",raw:"新报价"},assess);
  p=await advance(p,{action:"confirm"},assess);
  const deliver=(choice:number)=>mutation.parse({action:"deliver",choice,reason:"交期满足要求"});
  await assert.rejects(advance(p,deliver(9),assess),/合格方案/);
  p=await advance(p,deliver(8),assess);
  assert.match(p.deliveries[3].text,/选择 Paper Mill/);
  for(const raw of ["改价","确认交期"]){
    p=await advance(p,{action:"reply",index:8,raw},async(_,docs)=>{
      assert.deepEqual(docs,raw==="改价"?["新报价","改价"]:["新报价","改价","确认交期"]);
      return {...a,unitMinor:1200};
    });
    p=await advance(p,{action:"confirm"},assess);
  }
  assert.equal(p.rounds.length,5);
  assert.equal(p.rounds[2].results[8].unitMinor,1500);
  assert.equal(p.rounds[4].results[8].unitMinor,1200);
  assert.ok(p.deliveries[3]);
  assert.equal(p.deliveries[5],undefined);
});
