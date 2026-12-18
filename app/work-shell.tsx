"use client";
import { useEffect,useRef,useState,type ReactNode } from "react";
import type { Summary } from "../lib/projects/model";
import { Drawer } from "./review";
export async function requestWork(path="",data?:unknown){
  const headers=new Headers();
  if(location.protocol==="https:"){
    const name="quotepilot.workspace";
    const key=localStorage.getItem(name)??crypto.randomUUID();
    localStorage.setItem(name,key);
    headers.set("x-quotepilot-workspace",key);
  }
  if(data)headers.set("Content-Type","application/json");
  const response=await fetch("/api/work"+path,{
    method:data?"POST":"GET",headers,body:data?JSON.stringify(data):undefined,cache:"no-store",
  });
  if(!response.headers.get("content-type")?.includes("application/json")){
    throw new Error("服务暂时不可用，请刷新并核对评审记录。");
  }
  const result=await response.json();
  if(!response.ok) throw Object.assign(new Error(result.error??"服务暂不可用，请刷新后再试。"),{status:response.status});
  return result;
}

type HistoryItem=Summary & {revision:number};
export function Shell({children,home=false,projectId,revision=0,busy=false,onDeleted}:{
  children:ReactNode;home?:boolean;projectId?:string;revision?:number;busy?:boolean;onDeleted?:()=>void;
}){
  const [items,setItems]=useState<HistoryItem[]>();
  const [target,setTarget]=useState<HistoryItem>();
  const [refreshVersion,setRefreshVersion]=useState(0);
  const [offline,setOffline]=useState(false);
  const [online,setOnline]=useState(false);
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    setOnline(location.protocol==="https:");
    let active=true;
    async function refresh(){
      try{
        const data=await requestWork();
        if(active){setItems(data.items);setOffline(false);}
      }catch{if(active)setOffline(true);}
    }
    function resume(e:PageTransitionEvent){if(e.persisted){setOpen(false);setTarget(undefined);refresh();}}
    refresh();
    window.addEventListener("pageshow",resume);
    return ()=>{active=false;window.removeEventListener("pageshow",resume);};
  },[projectId,revision,refreshVersion]);
  function deleted(item:HistoryItem){
    setTarget(undefined);
    setItems(list=>list?.filter(row=>row.id!==item.id));
    if(item.id===projectId){
      onDeleted?.();
      location.replace("/");
    }else setRefreshVersion(v=>v+1);
  }
  const history=<div className="project-links">
    {offline?<p role="alert">无法更新列表，请刷新重试。</p>:!items?<p role="status">正在读取项目…</p>:!items.length?<p>暂无历史项目</p>:null}
    {items?.map(item=><div key={item.id} className="history-entry">
      <a className="project-row" href={"/projects/"+item.id}
        aria-current={item.id===projectId?"page":undefined} title={item.title+" · "+item.next}>
        <strong>{item.title}</strong>
        <small>{item.step}<span>{item.updated.length===10?item.updated:new Date(item.updated).toLocaleDateString("zh-CN")}</span></small>
      </a>
      <button className="delete-project" aria-label={"删除项目「"+item.title+"」"} title="删除项目"
        disabled={busy && projectId===item.id} onClick={()=>setTarget(item)}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>
        </svg>
      </button>
    </div>)}
  </div>;
  return <div className="app-shell pilot">
    <aside className="sidebar">
      <a className="brand" href="/"><span className="brand-sticker">Q<i/></span><span>QuotePilot<small>AI 采购评审助手</small></span></a>
      <nav className="sidebar-section">
        <span className="label">工作区</span>
        <a className={"nav-item"+(home?" active":"")} href="/"><span className="nav-dot"/>我的项目</a>
        <a className="nav-item" href="/#create">＋ 新建项目</a>
        <span className="label history-label" id="history">历史项目</span>
        {history}
      </nav>
      <div className="sidebar-bottom"><span className="local-dot"/> {online?"此浏览器的工作区":"个人工作区"}<small style={{display:"block"}}>{online?"仅供演示，请勿录入敏感信息":"邮件仅起草，由你发送"}</small></div>
      <button className="text-action mobile-project" onClick={()=>setOpen(true)}>历史项目</button>
    </aside>
    {open&&<Drawer title="历史项目" onClose={()=>setOpen(false)}>{history}</Drawer>}
    {target&&<DeleteProject item={target} current={target.id===projectId} onClose={()=>setTarget(undefined)} onDeleted={deleted}/>}
    <main className="workspace pilot-main">{children}</main>
  </div>;
}

function DeleteProject({item,current,onClose,onDeleted}:{
  item:HistoryItem;current:boolean;onClose:()=>void;onDeleted:(item:HistoryItem)=>void;
}){
  const ref=useRef<HTMLDialogElement>(null);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  async function remove(){
    if(pending || error)return;
    setPending(true);
    try{
      await requestWork("",{id:item.id,revision:item.revision,mutation:{action:"delete"}});
      onDeleted(item);
    }catch(e){
      setError((e as Error).message);
      setPending(false);
    }
  }
  return <dialog ref={ref} className="card delete-confirm" aria-labelledby="delete-title" aria-describedby="delete-description"
    onCancel={e=>{e.preventDefault();if(!pending)onClose();}}>
    <h2 id="delete-title">删除项目？</h2>
    <p id="delete-description">「<strong>{item.title}</strong>」的报价、往来邮件、评审记录和采购建议将从你的工作区删除，无法撤销。{current&&"未保存的修改也会丢失，删除后将返回首页。"}</p>
    {error&&<p role="alert">{error}</p>}
    <div className="pilot-actions">
      <button className="button" disabled={pending} onClick={onClose}>{error?"关闭":"取消"}</button>
      {!error&&<button className="button confirm-remove" disabled={pending} onClick={remove}>{pending?"正在删除…":"确认删除"}</button>}
    </div>
  </dialog>;
}
