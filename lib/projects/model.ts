import { z } from "zod";

const source=z.string().trim().min(1).max(20000);
export const intake=z.strictObject({
  title:z.string().trim().min(1).max(80),
  brief:z.string().trim().max(5000),
  quotes:z.array(z.string().trim().max(20000)).min(1).max(8),
});
export type Intake=z.infer<typeof intake>;
const amount=z.int().min(0).max(1000000000);
const note=z.string().trim().min(1).max(500);
export const finding=z.strictObject({
  name:z.string().trim().min(1).max(90),
  currency:z.string().regex(/^[A-Z]{3}$/).nullable(),
  unitMinor:amount.nullable(),units:z.int().min(1).max(1000000).nullable(),extrasMinor:amount.nullable(),
  minimumUnits:z.int().positive().max(1000000).optional(),
  terms:note, failures:z.array(note).max(10), questions:z.array(note).max(10),
  email:z.string().trim().max(2500), evidence:z.array(note).min(1).max(12),
});
export type Finding=z.infer<typeof finding>;
export type Round={results:Finding[];time:string;update?:{index:number;raw:string;kind?:"add"}};
export type Delivery={text:string;time:string};
export type Project=Intake & {
  id:string;revision:number;updated:string;rounds:Round[];pending:Round|null;
  deliveries:Record<string,Delivery>;
  requestOriginal?:string;
  attachments?:{index:number;filename:string;pdfBase64:string}[];
};
export type Summary=Pick<Project,"id"|"title"|"updated"> & {step:string;next:string};
export const mutation=z.discriminatedUnion("action",[
  z.strictObject({action:z.literal("save"),input:intake}),
  z.strictObject({action:z.literal("run"),input:intake}),
  z.strictObject({action:z.literal("add"),raw:source}),
  z.strictObject({action:z.literal("reply"),index:z.int().min(0),raw:source}),
  z.strictObject({action:z.literal("confirm")}),
  z.strictObject({action:z.literal("cancel")}),
  z.strictObject({action:z.literal("deliver"),choice:z.int().min(-1),reason:note}),
]);
export type Mutation=z.infer<typeof mutation>;
export class ProjectError extends Error {}
export function workspaceDocument(project:Project){
  const {id,revision,...document}=project;
  return {...document,meta:summary(project)};
}
export const lastRound=(p:Project)=>p.rounds.at(-1);
export const current=(p:Project)=>p.pending??lastRound(p);
export const delivered=(p:Project)=>p.pending?undefined:p.deliveries[p.rounds.length];
export const unavailable=(r:Finding)=>r.minimumUnits!==undefined && r.units!==null && r.minimumUnits>r.units;
export const total=(r:Finding)=>!unavailable(r) && r.currency && r.unitMinor!==null && r.units!==null && r.extrasMinor!==null
  ? r.unitMinor*r.units+r.extrasMinor:null;
export function price(r:Finding,minor=total(r)) {
  return minor===null?(unavailable(r)?"本次数量不可订":"待核实"):r.currency+" "+(minor/100).toLocaleString("en-US",{maximumFractionDigits:2});
}
export function status(r:Finding) {
  return r.failures.length || unavailable(r)?"ineligible":r.questions.length || total(r)===null?"needs_clarification":"eligible";
}
// Keep original indices for source documents, replies and decisions.
export function orderedOffers(results:Finding[]) {
  return results.map((offer,index)=>({offer,index})).sort(({offer:a},{offer:b})=>{
    const left=total(a),right=total(b);
    if(left===null || right===null)return Number(left===null)-Number(right===null);
    return a.currency!.localeCompare(b.currency!) || left-right;
  });
}
export function compare(results:Finding[]) {
  const eligible=results.filter(r=>status(r)==="eligible");
  const mixed=new Set(eligible.map(r=>r.currency)).size>1;
  const min=Math.min(...eligible.map(r=>total(r)!));
  const winners=mixed?[]:eligible.filter(r=>total(r)===min);
  const waiting=orderedOffers(results).map(row=>row.offer).filter(r=>status(r)==="needs_clarification");
  // Prioritize clarifications that could lower the current eligible price.
  const opportunity=waiting.find(r=>winners.length && r.currency===winners[0].currency && total(r)!==null && total(r)!<min);
  if(opportunity)waiting.unshift(...waiting.splice(waiting.indexOf(opportunity),1));
  const lead=winners.length?winners.map(r=>r.name).join("、")+(winners.length>1?" 并列最低":" 优先")+" · "+price(winners[0])
    :mixed?"合格报价币种不同，暂不排名":"暂缓定标";
  return {eligible,mixed,winners,waiting,lead};
}
export function summary(p:Project):Summary {
  const base={id:p.id,title:p.title,updated:p.updated};
  const round=current(p);
  if(!round) {
    const ready=p.quotes.some(Boolean) && p.brief;
    return {...base,step:ready?"待评审":"待录入",next:ready?"报价已备好，可以开始评审":"补充采购需求和供应商报价"};
  }
  if(p.pending) return {...base,step:"待审核",next:"核对第 "+(p.rounds.length+1)+" 轮结果与证据"};
  if(delivered(p)) return {...base,step:"已交付",next:"查看采购建议与决策依据"};
  const {waiting,lead}=compare(round.results);
  return waiting.length?{...base,step:"待澄清",next:waiting[0].name+" · "+(waiting[0].questions[0]??"核实总价")}
    :{...base,step:"待决策",next:lead};
}
export function changes(p:Project) {
  const round=current(p);
  if(!round?.update) return [];
  const before=p.pending?lastRound(p):p.rounds.at(-2);
  if(!before)return [];
  const index=round.update.index;
  const old=before.results[index], now=round.results[index];
  if(round.update.kind==="add") return ["新增供应商 "+now.name+"，已与此前 "+before.results.length+" 家报价一同比较。"];
  const details:string[]=[];
  const prior=compare(before.results);
  const currentBest=compare(round.results);
  if(prior.winners.length && currentBest.winners.length && !prior.winners.includes(old) && currentBest.winners.includes(now)){
    details.push("最低成本合格候选从 "+prior.winners.map(x=>x.name).join("、")+" 变为 "+currentBest.winners.map(x=>x.name).join("、")+"。");
  }
  if(status(old)==="needs_clarification" && status(now)==="eligible") details.push(now.name+" 已补齐关键信息，符合采购要求。");
  if(old.currency===now.currency && total(old)!==null && total(now)!==null){
    const diff=total(now)!-total(old)!;
    details.push(now.name+(diff?" 本单较上轮"+(diff>0?"增加 ":"减少 ")+price(now,Math.abs(diff)):" 本次总额不变")+"。");
  }
  return details;
}
export function recommendation(p:Project,choice:number,reason:string) {
  const round=lastRound(p);
  if(!round || p.pending) throw new ProjectError("请先核对本轮评审。");
  const selected=round.results[choice];
  if(choice!==-1 && (!selected || status(selected)!=="eligible")) throw new ProjectError("请选择合格方案，或暂缓采购。");
  const {lead}=compare(round.results);
  return [
    p.title+"｜采购建议 · 第 "+p.rounds.length+" 轮",
    "采购需求　"+p.brief,"",
    "建议　"+(selected?"选择 "+selected.name+"，订单总额 "+price(selected):"暂缓采购"),
    "决策依据　"+reason,"成本比较　"+lead,...changes(p),"","报价与风险",
    ...round.results.map(r=>{
      const diff=selected && r.currency===selected.currency && status(r)==="eligible" && selected!==r?total(r)!-total(selected)!:null;
      return "• "+r.name+" · "+price(r)+" · "+({eligible:"合格",ineligible:"不合格",needs_clarification:"待澄清"})[status(r)]
        +(diff===null?"":diff===0?"，与所选方案同价":"，比所选方案"+(diff>0?"高 ":"低 ")+price(r,Math.abs(diff)))
        +"\n  "+[r.terms,...r.failures,...r.questions].join(" ");
    }),"","下一步　"+(selected?"下单前核实 "+selected.name+" 的最终书面报价及交付条款。":"补齐缺失信息或重新询价后复审。"),
  ].join("\n");
}

export type Assess=(brief:string,documents:string[],prior?:Finding)=>Promise<Finding>;
export async function advance(p:Project,m:Mutation,assess:Assess):Promise<Project>{
  const time=new Date().toISOString();
  const next={...p,revision:p.revision+1,updated:time};
  if(m.action==="confirm" || m.action==="cancel"){
    if(!p.pending) throw new ProjectError("没有待审结果。");
    if(m.action==="cancel")return {...next,pending:null};
    const added=p.pending.update?.kind==="add"?p.pending.update.raw:null;
    return {...next,pending:null,quotes:added?[...p.quotes,added]:p.quotes,rounds:[...p.rounds,p.pending]};
  }
  if(p.pending) throw new ProjectError("请先确认或取消待审结果。");
  if(m.action==="deliver"){
    return {...next,deliveries:{...p.deliveries,[p.rounds.length]:{time,text:recommendation(p,m.choice,m.reason)}}};
  }
  if(m.action==="add"){
    const prior=lastRound(p);
    if(!prior)throw new ProjectError("请在首轮资料中添加供应商。");
    const key=(s:string)=>s.replace(/\s+/g," ").trim().toLowerCase();
    if(p.quotes.some(q=>key(q)===key(m.raw)))throw new ProjectError("这份报价已录入，请检查原文。");
    const added=await assess(p.brief,[m.raw]);
    if(prior.results.some(r=>key(r.name)===key(added.name)))throw new ProjectError("该供应商已存在，请打开对应供应商录入修订报价。");
    return {...next,pending:{results:[...prior.results,added],time,update:{index:prior.results.length,raw:m.raw,kind:"add"}}};
  }
  if(m.action==="reply"){
    const prior=lastRound(p);
    if(!prior || m.index>=prior.results.length) throw new ProjectError("未找到对应的供应商。");
    const documents=[p.quotes[m.index],...p.rounds.flatMap(r=>r.update?.index===m.index && r.update.kind!=="add"?[r.update.raw]:[])];
    if(documents.join("").length+m.raw.length>60000) throw new ProjectError("该供应商资料超过 60,000 字符，请精简回函。");
    const results=[...prior.results];
    results[m.index]=await assess(p.brief,[...documents,m.raw],results[m.index]);
    return {...next,pending:{time,results,update:{index:m.index,raw:m.raw}}};
  }
  if(p.rounds.length) throw new ProjectError("已有确认记录，请通过补充回函更新。");
  // An edited source can no longer be attributed to the original attachment.
  const retained={...next,requestOriginal:p.brief===m.input.brief?p.requestOriginal:undefined,
    attachments:p.attachments?.filter(a=>p.quotes[a.index]===m.input.quotes[a.index])};
  if(m.action==="save") return {...retained,...m.input};
  const quotes=m.input.quotes.filter(Boolean);
  if(!m.input.brief || !quotes.length) throw new ProjectError("请填写采购需求和至少一份报价。");
  if(new Set(quotes).size!==quotes.length) throw new ProjectError("发现重复报价，请合并同一供应商的资料。");
  const results=await Promise.all(quotes.map(async (q,i)=>{
    try{return await assess(m.input.brief,[q]);}
    catch(e){if(e instanceof ProjectError) throw new ProjectError("供应商 "+(i+1)+" · "+e.message);throw e;}
  }));
  return {...retained,...m.input,quotes,attachments:retained.attachments?.filter(a=>quotes[a.index]===p.quotes[a.index]),pending:{time,results}};
}

export const copyRequest=z.strictObject({
  from:z.uuid(),revision:z.int().nonnegative(),title:intake.shape.title,
  stage:z.union([z.literal("current"),z.literal("brief"),z.literal("quotes"),z.int().positive()]),
});
export type CopyStage=z.infer<typeof copyRequest>["stage"];

export function copyProject(p:Project,title:string,stage:CopyStage):Project{
  const base={...p,id:crypto.randomUUID(),revision:0,title,updated:new Date().toISOString()};
  if(stage==="current")return structuredClone(base);
  const count=typeof stage==="number"?stage:0;
  if(count>p.rounds.length)throw new ProjectError("找不到该轮评审，请刷新。");
  const length=stage==="brief"?0:p.rounds[Math.max(0,count-1)]?.results.length??p.quotes.length;
  return structuredClone({...base,rounds:p.rounds.slice(0,count),pending:null,deliveries:{},
    quotes:length?p.quotes.slice(0,length):[""],attachments:p.attachments?.filter(a=>a.index<length)});
}
