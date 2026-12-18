import { createHash } from "node:crypto";
import type { neon } from "@neondatabase/serverless";
import { StateError } from "../agent/actions.ts";
import { localOnly } from "../agent/http.ts";
import type { Mutation } from "./model.ts";

type Sql=ReturnType<typeof neon<false,false>>;
const hash=(value:string)=>createHash("sha256").update(value).digest("hex");

export function workspaceOwner(request:Request) {
  if(!process.env.VERCEL){
    if(localOnly(request))throw new StateError("仅限本机工作台访问。",403);
    return null;
  }
  const h=request.headers,host=h.get("host"),origin=h.get("origin");
  if(process.env.VERCEL_ENV!=="production" || !host ||
    ![process.env.VERCEL_PROJECT_PRODUCTION_URL,process.env.VERCEL_URL].includes(host) ||
    h.get("sec-fetch-site")==="cross-site" || (origin && origin!=="https://"+host) ||
    (request.method==="POST" && (!origin || h.get("content-type")?.split(";")[0]!=="application/json"))){
    throw new StateError("请从正式展示网址打开工作台。",403);
  }
  const key=h.get("x-quotepilot-workspace");
  if(!key || !/^[a-f0-9-]{36}$/.test(key))throw new StateError("请启用浏览器本地存储后刷新。",403);
  return hash(key);
}

export function aiUnits(m:Mutation){
  if(m.action==="run")return m.input.quotes.filter(Boolean).length;
  return m.action==="add" || m.action==="reply"?1:0;
}

// Each counter is reserved atomically in Postgres, including across concurrent functions.
async function reserve(sql:Sql,bucket:string,seconds:number,units:number,limit:number,message:string){
  const slot=Math.floor(Date.now()/1000/seconds);
  const result=await sql`
    INSERT INTO quotepilot.usage_limits AS q(bucket,window_start,used)
    VALUES (${bucket},${slot},${units})
    ON CONFLICT (bucket) DO UPDATE SET window_start=excluded.window_start,
      used=CASE WHEN q.window_start<excluded.window_start THEN excluded.used ELSE q.used+excluded.used END
    WHERE q.window_start<excluded.window_start OR
      (q.window_start=excluded.window_start AND q.used+excluded.used<=${limit})
    RETURNING used`;
  if(!result.length)throw new StateError(message,429);
}
export async function limitOnline(sql:Sql,request:Request,units:number){
  const ip=request.headers.get("x-vercel-forwarded-for") || request.headers.get("x-forwarded-for") || "unknown";
  const key=hash(ip.split(",")[0].trim());
  if(units){
    await reserve(sql,"ai:"+key,600,units,16,"当前网络每 10 分钟最多分析 16 份报价或回函，请稍后重试。");
    await reserve(sql,"ai:all",86400,units,80,"今日展示额度已用完，仍可查看历史项目。");
  }else{
    await reserve(sql,"write:"+key,600,1,60,"操作过于频繁，请稍后再试。");
    await reserve(sql,"write:all",86400,1,1000,"今日写入额度已用完，请稍后再试。");
  }
}
