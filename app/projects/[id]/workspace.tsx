"use client";
import { useEffect,useRef,useState } from "react";
import { Shell,requestWork } from "../../work-shell";
import { Section,Drawer,Status } from "../../review";
import { changes,compare,current,delivered,lastRound,orderedOffers,price,recommendation,status,total,
  type CopyStage,type Intake,type Mutation,type Project,type Round,type Finding } from "../../../lib/projects/model";

const inputOf=({title,brief,quotes}:Project)=>({title,brief,quotes});
const stamp=(time:string)=>time.length===10?time:new Date(time).toLocaleString("zh-CN",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"});
export default function Workspace({id}:{id:string}){
  const [project,setProject]=useState<Project>();
  const [historyVersion,setHistoryVersion]=useState(0);
  const [form,setForm]=useState<Intake>({title:"",brief:"",quotes:[""]});
  const [configured,setConfigured]=useState(false);
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [detail,setDetail]=useState<number>();
  const [reply,setReply]=useState("");
  const [adding,setAdding]=useState(false);
  const [copyStage,setCopyStage]=useState<CopyStage>();
  const [decide,setDecide]=useState(false);
  useEffect(()=>{
    let active=true;
    async function load(){
      try{
        const data=await requestWork("?id="+encodeURIComponent(id));
        if(active){setProject(data.project);setForm(inputOf(data.project));setConfigured(data.configured);}
      }catch(e){if(active)setError((e as Error).message);}
    }
    function resume(e:PageTransitionEvent){
      if(e.persisted)requestWork("?id="+encodeURIComponent(id)).catch((error:{status?:number})=>{
        if(active && error.status===404){removed.current=true;location.replace("/");}
      });
    }
    window.addEventListener("pageshow",resume);
    load();return ()=>{active=false;window.removeEventListener("pageshow",resume);};
  },[id]);
  const removed=useRef(false);
  const dirty=!!project && JSON.stringify(form)!==JSON.stringify(inputOf(project));
  useEffect(()=>{
    if(!dirty && !reply && !busy)return;
    const warn=(e:BeforeUnloadEvent)=>{if(!removed.current)e.preventDefault();};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty,reply,busy]);
  if(!project)return <Shell projectId={id}><a className="text-action" href="/">← 我的项目</a><p role="status">{error||"正在打开项目…"}</p></Shell>;
  const p=project;
  const round=current(p);
  const delivery=delivered(p);
  const offers=round?orderedOffers(round.results):[];
  const currencies=new Set(offers.filter(({offer})=>total(offer)!==null).map(({offer})=>offer.currency));
  const step=!round?0:p.pending?1:delivery?3:compare(round.results).waiting.length?2:3;
  const canReply=!p.pending;
  function close(){
    if(busy)return;
    setAdding(false);setCopyStage(undefined);setDetail(undefined);setDecide(false);setReply("");setError("");
  }
  async function send(m:Mutation){
    if(busy)return;
    setError("");setBusy(m.action);setMessage("");
    try{
      const request=async (revision:number,mutation:Mutation)=>(await requestWork("",{id,revision,mutation})).project as Project;
      let revision=p.revision;
      if(m.action==="run" && dirty){
        const draft=await request(revision,{action:"save",input:form});
        setProject(draft);revision=draft.revision;setHistoryVersion(revision);
      }
      const next=await request(revision,m);
      setProject(next);setHistoryVersion(next.revision);setForm(inputOf(next));close();
      setMessage(m.action==="save"?"已保存，随时可以从历史项目继续。":m.action==="cancel"?"已取消本轮，原有记录未改变。":"");
      window.scrollTo(0,0);
    }catch(e){setError((e as Error).message);if(detail===undefined&&!decide&&!adding)window.scrollTo(0,0);}
    finally{setBusy("");}
  }
  const alert=error&&<p className="notice" role="alert">{error}</p>;
  return <Shell projectId={id} revision={historyVersion} busy={!!busy} onDeleted={()=>{removed.current=true;}}>
    <div className="pilot-actions top-line"><a className="text-action" href="/">← 我的项目</a>
      <div className="pilot-actions"><span className="muted">{dirty?"请先保存资料再复制":"已保存 · "+stamp(p.updated)}</span>
        <button className="button glass" disabled={dirty||!!busy} onClick={()=>setCopyStage("current")}>复制项目</button>
      </div></div>
    {copyStage!==undefined&&<CopyProject p={p} initial={copyStage} onClose={close}/>}
    <h1 className="work-title">{p.title}</h1>
    <ol className="progress-track" aria-label="评审流程">{["整理资料","核对报价","澄清风险","采购建议"].map((s,i)=>
      <li key={s} data-done={i<step||!!delivery} aria-current={!delivery&&step===i?"step":undefined}><span>{i<step||delivery?"✓":i+1}</span>{s}</li>)}</ol>
    {detail===undefined&&!decide&&!adding&&alert}
    {message&&<p className="muted" role="status">{message}</p>}
    {!round?<IntakeForm {...{form,setForm,configured,send,busy}}/>:<>
      <details className="brief-fold"><summary>采购需求 · {round.results.length} 家供应商</summary><p>{p.brief}</p>
        {p.requestOriginal&&<details><summary>查看内部采购需求原文</summary><blockquote className="paper-inset">{p.requestOriginal}</blockquote></details>}
      </details>
      {delivery?<div className="card report">
        <div className="pilot-actions"><h2>采购建议已生成</h2><span className="muted">{stamp(delivery.time)}</span></div>
        <p>{delivery.text}</p>
        <div className="pilot-actions"><Copy text={delivery.text} label="复制采购建议"/>
          <a className="button primary" href={"data:text/plain;charset=utf-8,"+encodeURIComponent(delivery.text)} download={p.title+"-采购建议.txt"}>下载建议 ↓</a></div>
      </div>:<Overview project={p} round={round} busy={!!busy} onSend={send} onDecide={()=>setDecide(true)} onDetail={setDetail}/>}
      <Section title="报价比较" action={p.pending?<span className="muted">确认或取消本轮后可继续录入</span>:
        <button className="button glass" disabled={!!busy} onClick={()=>{setError("");setAdding(true);}}>＋ 添加供应商报价</button>}>
        <p className="muted offer-guide">{currencies.size>1?"按币种分组，各组按总价从低到高":"按订单总价从低到高"}{offers.some(({offer})=>total(offer)===null)&&" · 无可比总价的报价排在最后"}</p>
        {canReply&&<p className="offer-hint">收到修订报价或澄清回复？点击对应供应商录入，确认后将保存为第 {p.rounds.length+1} 轮评审。</p>}
        <div className="card offer-list">
          {offers.map(({offer:r,index:i})=><button key={i} className="offer-row" onClick={()=>setDetail(i)}>
            <b>{r.name}</b><strong className="numeral">{price(r)}</strong>
            <Status item={{status:status(r)}}/><span className="offer-summary">{r.failures[0]||r.questions[0]||r.terms}</span><span aria-hidden>↗</span>
          </button>)}
        </div>
      </Section>
      {round.results.some(r=>r.questions.length>0)&&<Section title="需要追问" action={<span className="muted">邮件草稿 · 未发送</span>}>
        {round.results.map((r,i)=>!!r.questions.length&&<article key={i} className="card follow-up">
          <h3>{r.name}</h3>{r.questions.map((q,j)=><p key={j}>{q}</p>)}
          <details><summary>查看澄清邮件</summary><blockquote>{r.email}</blockquote></details>
          <div className="pilot-actions"><Copy text={r.email} label="复制澄清邮件"/>
          {canReply?<button className="button primary" onClick={()=>setDetail(i)}>录入回函 →</button>:p.pending?<span className="muted">确认本轮后可录入回函</span>:null}</div>
        </article>)}
      </Section>}
      {!!p.rounds.length&&<Section title="评审记录">
        <div className="card timeline">{p.rounds.map((row,i)=><details key={i}>
          <summary>第 {i+1} 轮 · {row.update?row.results[row.update.index].name+(row.update.kind==="add"?" 新增报价":" 回函"):"首轮报价"}　<span className="muted">{stamp(row.time)}</span></summary>
          {row.results.map((r,j)=><p key={j}>{r.name} · {price(r)} · {[r.terms,...r.failures,...r.questions].join(" ")}</p>)}
          {row.results.map((r,j)=>r.email&&(!row.update||row.update.index===j)&&<details key={j}><summary>{r.name} · 澄清邮件</summary><blockquote>{r.email}</blockquote></details>)}
          {row.update&&<details><summary>{row.update.kind==="add"?"新增报价原文":"供应商回函原文"}</summary><blockquote>{row.update.raw}</blockquote></details>}
          <button className="text-action" disabled={!!busy} onClick={()=>setCopyStage(i+1)}>从第 {i+1} 轮重新开始 ↗</button>
          {p.deliveries[i+1]&&<details><summary>当时的采购建议</summary><blockquote>{p.deliveries[i+1].text}</blockquote></details>}
        </details>).reverse()}</div>
      </Section>}
      {adding&&<Drawer title="添加供应商报价" onClose={close}>
        <p>我会根据当前采购需求核对这家报价，并和现有 {round.results.length} 家一起比较。确认前不影响已有记录。</p>
        <label>新供应商报价与邮件<textarea rows={10} maxLength={20000} placeholder="粘贴一家新供应商的原文，保留公司名称、价格和交付条款。" value={reply} disabled={!!busy} onChange={e=>setReply(e.target.value)}/></label>
        <p className="muted">{configured?"仅向 DeepSeek 提交采购需求和这份新资料，按用量计费。已有供应商的修订报价请在对应供应商详情中录入。":"请先配置 DeepSeek 密钥。"}</p>
        {busy==="add"?<ReviewProgress action="add"/>:<button className="button primary" disabled={!!busy||!configured||!reply.trim()} onClick={()=>send({action:"add",raw:reply})}>分析新报价并预览第 {p.rounds.length+1} 轮</button>}
        {alert}
      </Drawer>}
      {detail!==undefined&&<Drawer title={round.results[detail].name} onClose={close}>
        <Details p={p} round={round} index={detail}/>
        {canReply&&<><h3>录入回函或修订报价</h3>
          <textarea aria-label="供应商回函" placeholder="粘贴这家供应商的新邮件或修订报价" rows={6} value={reply} maxLength={20000} disabled={!!busy} onChange={e=>setReply(e.target.value)}/>
          <p className="muted">仅向 DeepSeek 提交采购需求与本家资料，按用量计费。</p>
          {busy==="reply"?<ReviewProgress action="reply"/>:<button className="button primary" disabled={!!busy||!configured||!reply.trim()} onClick={()=>send({action:"reply",index:detail,raw:reply})}>分析并预览第 {p.rounds.length+1} 轮评审</button>}</>}
        {alert}
      </Drawer>}
      {decide&&<Drawer title="确认采购建议" onClose={close}>
        <Decision p={p} onSend={send} busy={!!busy}/>{alert}
      </Drawer>}
    </>}
  </Shell>;
}

const reviewSteps={
  run:["正在梳理采购需求与交付条件","正在提取各家报价、运费和交期","正在核对原文，查找风险和缺失条款","正在整理报价对比与澄清问题"],
  add:["正在识别新供应商与报价明细","正在核算总价和附加费用","正在核对规格、交期与采购要求","正在将新报价纳入本轮比较"],
  reply:["正在对照回函与原始报价","正在核对价格和交付条件的变化","正在检查哪些问题仍需澄清","正在更新风险判断与评审预览"],
};

function ReviewProgress({action,count}:{action:keyof typeof reviewSteps;count?:number}){
  const panel=useRef<HTMLElement>(null);
  const [seconds,setSeconds]=useState(0);
  useEffect(()=>{
    panel.current?.scrollIntoView({block:"nearest"});
    const start=performance.now();
    const timer=window.setInterval(()=>setSeconds(Math.floor((performance.now()-start)/1000)),1000);
    return ()=>window.clearInterval(timer);
  },[]);
  const steps=reviewSteps[action];
  const stage=seconds<3?0:seconds<8?1:seconds<15?2:3;
  return <section className="review-progress" ref={panel} aria-label="AI 评审进度">
    <header><span>AI 评审 · {action==="run"?count+" 家供应商":action==="add"?"新增报价":"供应商回函"}</span>
      <span>已用 {seconds} 秒</span></header>
    <strong role="status" aria-atomic="true">{seconds>=30?"仍在等待 AI 返回评审结果":steps[stage]}…</strong>
    <div aria-hidden="true">{steps.map((step,i)=><i key={step} className={i===stage?"active":i<stage?"past":""}/>)}</div>
    <small>阶段为预估，请保留此页。分析结束后会自动打开预览。</small>
  </section>;
}

function IntakeForm({form,setForm,configured,send,busy}:{form:Intake;setForm:(x:Intake)=>void;configured:boolean;send:(m:Mutation)=>void;busy:string}){
  const count=form.quotes.filter(q=>q.trim()).length;
  return <div className="card intake">
    <h2>把这笔采购交给我</h2>
    <p className="muted">首轮最多 8 家，每家供应商放一栏，报价和往来邮件按时间一起粘贴。我会逐家核对，再汇总比较。</p>
    <label>采购需求<textarea rows={3} disabled={!!busy} value={form.brief} maxLength={5000} placeholder="品名、数量、规格、必须满足的交付条件…" onChange={e=>setForm({...form,brief:e.target.value})}/></label>
    {form.quotes.map((q,i)=><div key={i}>
      <div className="pilot-actions"><label htmlFor={"q"+i}>供应商 {i+1} · 报价与邮件</label>
      {form.quotes.length>1&&<button className="text-action" disabled={!!busy} onClick={()=>setForm({...form,quotes:form.quotes.filter((_,j)=>j!==i)})}>移除</button>}</div>
      <textarea rows={5} id={"q"+i} disabled={!!busy} value={q} maxLength={20000} placeholder="直接粘贴原文，保留公司名称、价格、交期及条款。" onChange={e=>setForm({...form,quotes:form.quotes.map((v,j)=>j===i?e.target.value:v)})}/>
    </div>)}
    {form.quotes.length<8&&<button className="text-action" disabled={!!busy} onClick={()=>setForm({...form,quotes:[...form.quotes,""]})}>＋ 添加一家供应商</button>}
    {busy==="run"?<ReviewProgress action="run" count={count}/>:<div className="intake-footer">
      <p className="muted">{configured?"项目保存在 Neon。分析会将需求和每家原文分别提交至 DeepSeek，按用量计费。请先移除敏感信息。":"尚未配置 DeepSeek，可先保存资料。"}</p>
      <div className="pilot-actions">
        <button className="button" disabled={!!busy} onClick={()=>send({action:"save",input:form})}>{busy==="save"?"保存中…":"保存资料"}</button>
        <button className="button primary" disabled={!configured || !!busy || !count || !form.brief.trim()} onClick={()=>send({action:"run",input:form})}>
          开始 AI 评审 · {count} 家 →</button>
      </div>
    </div>}
  </div>;
}

function Overview({project:p,round,busy,onSend,onDetail,onDecide}:{project:Project;round:Round;busy:boolean;onSend:(m:Mutation)=>void;onDetail:(i:number)=>void;onDecide:()=>void}){
  const {eligible,winners,waiting,mixed}=compare(round.results);
  const [best]=winners;
  const [first]=waiting;
  const revised=!!round.update;
  const change=changes(p);
  const cheaper=first && best && first.currency===best.currency && total(first)!==null
    ?total(best)!-total(first)!:0;
  const runner=best && orderedOffers(eligible).find(({offer})=>!winners.includes(offer))?.offer;
  return <section className="card overview">
    <div className="review-meta">
      <p className="eyebrow"><span className="local-dot"/>采购评审 · 第 {p.rounds.length+Number(!!p.pending)} 轮 · {p.pending?"待确认":"已确认"}</p>
      <span className="muted">共 {round.results.length} 家 · {eligible.length} 家合格 · {waiting.length} 家待澄清 · {round.results.length-eligible.length-waiting.length} 家不合格</span>
    </div>
    {best?<div className="review-lead">
      <div><span>{winners.length>1?"合格报价并列最低":"合格报价最低"}</span>
        <h2>{winners.map(r=>r.name).join("、")}</h2></div>
      <strong className="numeral">{price(best)}</strong>
    </div>:<h2>{mixed?"合格报价币种不同，暂不排名":"暂无合格报价，建议暂缓采购"}</h2>}
    <dl className="review-facts">
      {winners.map((r,i)=><div key={i}><dt>总价构成</dt><dd>{winners.length>1&&<b>{r.name} · </b>}
        <CostBreakdown offer={r}/></dd></div>)}
      {runner&&<div><dt>合格价差</dt><dd>{runner.name} 报价 {price(runner)}，比 {winners.length>1?"并列最低价":best.name} 高 <b>{price(runner,total(runner)!-total(best)!)}</b>。</dd></div>}
      {round.update&&<div><dt>本轮变化</dt><dd>{change.length?change.join(" "):"已根据 "+round.results[round.update.index].name+" 的回函重新核对报价。"}</dd></div>}
      {first&&<div className="review-next"><dt>优先澄清</dt><dd><b>{first.name}</b> · {price(first)}
        {cheaper>0&&<>，比合格最低价低 <b>{price(first,cheaper)}</b></>}
        <details><summary>查看待确认的问题（{first.questions.length||1}）</summary>
          {first.questions.length?first.questions.map((q,i)=><p key={i}>{q}</p>):<p>请确认本单总价及费用明细。</p>}
        </details></dd></div>}
    </dl>
    <div className="pilot-actions">
      {p.pending?<><button className="text-action" disabled={busy} onClick={()=>onSend({action:"cancel"})}>{revised?"取消本轮更新":"返回修改资料"}</button>
        <button className="button primary" disabled={busy} onClick={()=>onSend({action:"confirm"})}>确认本轮评审 →</button></>
        :first?<><button className="text-action" onClick={onDecide}>按现有结果生成建议</button><button className="button primary" onClick={()=>onDetail(round.results.indexOf(first))}>追问供应商 →</button></>
        :<button className="button primary" onClick={onDecide}>生成采购建议 →</button>}
    </div>
  </section>;
}
function CostBreakdown({offer:r}:{offer:Finding}){
  if(r.unitMinor===null || r.units===null)return null;
  const unitPrice=(r.unitMinor/100).toLocaleString("en-US",{minimumFractionDigits:2});
  return <>{r.units.toLocaleString("en-US")} × {r.currency} {unitPrice}{r.extrasMinor?<> + 附加费 {price(r,r.extrasMinor)}</>:null} = {price(r)}</>;
}
function Details({p,round,index}:{p:Project;round:Round;index:number}){
  const r=round.results[index];
  const correspondence=p.rounds.flatMap(item=>[
    ...(item.update?.index===index&&item.update.kind!=="add"?[{label:"供应商回函",raw:item.update.raw}]:[]),
    ...(item.results[index]?.email && (!item.update || item.update.index===index)?[{label:"澄清邮件",raw:item.results[index].email}]:[]),
  ]);
  const added=round.update?.kind==="add" && round.update.index===index;
  const docs=[{label:"初次报价",raw:p.quotes[index]??round.update?.raw},...correspondence];
  if(!added && p.pending?.update?.index===index) docs.push({label:"待审核回函",raw:p.pending.update.raw});
  return <>
    <div className="drawer-intro"><Status item={{status:status(r)}}/><strong className="numeral">{price(r)}</strong></div>
    <p>{r.terms}</p>
    {total(r)!==null&&<p className="muted"><CostBreakdown offer={r}/></p>}
    {[...r.failures,...r.questions].map((q,i)=><p className="notice" key={i}>{q}</p>)}
    {r.email&&<><h3>澄清邮件草稿</h3><blockquote>{r.email}</blockquote><Copy label="复制澄清邮件" text={r.email}/></>}
    <details><summary>核对原文证据 · {r.evidence.length} 条</summary>
      {r.evidence.map((q,i)=><blockquote key={i} className="paper-inset">{q}</blockquote>)}
    </details>
    <details><summary>全部往来资料 · {docs.length} 份</summary>
      {p.attachments?.filter(a=>a.index===index).map(a=><a key={a.filename} className="text-action" download={a.filename} href={"data:application/pdf;base64,"+a.pdfBase64}>下载原始报价 · {a.filename} ↓</a>)}
      {docs.map((doc,i)=><div key={i}><b>{doc.label}</b><blockquote className="paper-inset">{doc.raw}</blockquote></div>)}
    </details>
  </>;
}
function Decision({p,busy,onSend}:{p:Project;busy:boolean;onSend:(m:Mutation)=>void}){
  const rows=lastRound(p)!.results;
  const {eligible,winners}=compare(rows);
  const [choice,setChoice]=useState(winners.length===1?rows.indexOf(winners[0]):-1);
  const [note,setNote]=useState("");
  const selected=rows[choice];
  const reason=note.trim() || (selected?(winners.includes(selected)?"满足已列条件，合格方案中总成本最低。":"满足已列条件。")+selected.terms:"暂不定标，待核实报价风险后复审。").slice(0,500);
  return <>
    <label>建议方案<select value={choice} onChange={e=>{setChoice(Number(e.target.value));setNote("");}}>
      <option value="-1">暂缓采购</option>
      {eligible.map(r=><option key={rows.indexOf(r)} value={rows.indexOf(r)}>{r.name} · {price(r)}</option>)}
    </select></label>
    <label>决策依据 · 留空采用下方建议<textarea rows={3} maxLength={500} value={note} placeholder="如有其他考虑，在这里补充你的选择理由" onChange={e=>setNote(e.target.value)}/></label>
    <h3>内部建议预览</h3>
    <blockquote className="paper-inset">{recommendation(p,choice,reason)}</blockquote>
    <button className="button primary" disabled={busy} onClick={()=>onSend({action:"deliver",choice,reason:reason.slice(0,500)})}>确认并生成建议</button>
  </>;
}
function Copy({text,label}:{text:string;label:string}){
  const [feedback,setFeedback]=useState("");
  return <button className="button" onClick={async()=>{
    try{await navigator.clipboard.writeText(text);setFeedback("已复制");}
    catch{setFeedback("请选中文字手动复制");}
    setTimeout(()=>setFeedback(""),2200);
  }}>{feedback||label}</button>;
}

function CopyProject({p,initial,onClose}:{p:Project;initial:CopyStage;onClose:()=>void}){
  const [stage,setStage]=useState<CopyStage>(initial);
  const [title,setTitle]=useState(p.title.slice(0,74)+" · 副本");
  const [working,setWorking]=useState(false);
  const [error,setError]=useState("");
  async function copy(){
    if(working||!title.trim())return;
    setWorking(true);
    try{
      const {id}=await requestWork("",{from:p.id,revision:p.revision,title,stage});
      location.assign("/projects/"+id);
    }catch(e){setError((e as Error).message);setWorking(false);}
  }
  return <Drawer title="复制项目" onClose={()=>{if(!working)onClose();}}>
    <p>选择从哪里开始。副本独立保存，原项目不变。复制不会调用 AI。</p>
    <label>新项目名称<input value={title} maxLength={80} disabled={working} onChange={e=>setTitle(e.target.value)}/></label>
    <label>起始阶段<select disabled={working} value={stage} onChange={e=>{
      const v=e.target.value;
      setStage(v==="current"||v==="brief"||v==="quotes"?v:Number(v));
    }}>
      <option value="current">当前进度 · 完整复制</option>
      <option value="brief">仅采购需求</option>
      {p.quotes.some(Boolean)&&<option value="quotes">首轮报价已录入 · 待分析</option>}
      {p.rounds.map((r,i)=><option key={i} value={i+1}>第 {i+1} 轮已确认 · {r.results.length} 家 · {stamp(r.time)}</option>)}
    </select></label>
    <p className="paper-inset">{stage==="current"?"保留全部已保存资料、待审核草稿、历史和采购建议。":
      stage==="brief"?"仅保留采购需求，可从头录入供应商报价。":
      stage==="quotes"?"保留首轮原始报价，重新分析时按模型用量计费。不会带入后续回函或评审结果。":
      "保留截至第 "+stage+" 轮的供应商资料与已确认评审，可继续录入回函或重新选择采购方案。不会带入后续资料或采购决定。"}</p>
    <button className="button primary" disabled={working||!title.trim()} onClick={copy}>{working?"正在复制…":"创建并打开副本"}</button>
    {error&&<p role="alert">{error}</p>}
  </Drawer>;
}
