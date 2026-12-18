"use client";
import { useEffect, useState } from "react";
import { Shell,requestWork } from "./work-shell";
export default function Home(){
  const [title,setTitle]=useState("");
  const [brief,setBrief]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    const focusTitle=()=>{if(location.hash==="#create")document.querySelector<HTMLInputElement>("#create input")?.focus();};
    focusTitle();
    window.addEventListener("hashchange",focusTitle);
    function resume(e:PageTransitionEvent){if(e.persisted)setBusy(false);}
    window.addEventListener("pageshow",resume);
    return ()=>{window.removeEventListener("pageshow",resume);window.removeEventListener("hashchange",focusTitle);};
  },[]);
  async function create(){
    if(busy || !title.trim())return;
    setBusy(true);setError("");
    try{
      const {id}=await requestWork("",{input:{title,brief,quotes:[""]}});
      location.assign("/projects/"+id);
    }catch(e){setError((e as Error).message);setBusy(false);}
  }
  return <Shell home>
    <div className="intro">
      <p className="eyebrow"><span className="local-dot"/> QuotePilot · 采购工作台</p>
      <h1>今天，要评审哪笔采购？</h1>
      <p>我来核对报价、找出风险，起草需要追问的邮件。收到回函后，我会更新比价，整理采购建议。</p>
    </div>
    <form id="create" className="card compose" onSubmit={e=>{e.preventDefault();create();}}>
      <input autoComplete="off" aria-label="项目名称" placeholder="项目名称，例如 12 月门店包装盒采购" value={title} required maxLength={80} onChange={e=>setTitle(e.target.value)}/>
      <textarea rows={4} aria-label="采购需求" placeholder="需要买什么？写下数量、规格、交期和必须满足的条件，也可以下一步再填。" value={brief} maxLength={5000} onChange={e=>setBrief(e.target.value)}/>
      <div className="pilot-actions"><span className="muted">下一步添加供应商报价和邮件</span>
        <button className="button primary" disabled={busy||!title.trim()}>{busy?"正在创建…":"创建项目 →"}</button></div>
      {error&&<p role="alert">{error}</p>}
    </form>
  </Shell>;
}
