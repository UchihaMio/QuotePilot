import { neon } from "@neondatabase/serverless";
import { z } from "zod";
import { complete } from "../../../lib/agent/complete";
import { aiUnits, limitOnline, workspaceOwner } from "../../../lib/projects/online";
import { privateJson, readJson, storageError } from "../../../lib/agent/http";
import { StateError } from "../../../lib/agent/actions";
import { ReviewError } from "../../../lib/agent/analyze";
import { reviewer } from "../../../lib/projects/analyze";
import { advance, copyProject, copyRequest, intake, mutation, ProjectError, workspaceDocument, type Project } from "../../../lib/projects/model";

export const maxDuration=240;
export const dynamic="force-dynamic";
const edit=z.strictObject({id:z.uuid(),revision:z.int().nonnegative(),
  mutation:z.union([mutation,z.strictObject({action:z.literal("delete")})])});
const create=z.strictObject({input:intake});
const configured=()=>Boolean(process.env.DEEPSEEK_API_KEY?.trim());
function connection(){
  if(!process.env.DATABASE_URL) throw new StateError("请先配置项目数据库。",503);
  return neon(process.env.DATABASE_URL);
}
async function read(id:string,owner:string|null):Promise<Project>{
  const sql=connection();
  const [row]=owner?await sql`SELECT id,revision,document FROM quotepilot.online_workspaces
    WHERE id=${id} AND owner_key IN ('seed',${owner}) ORDER BY (owner_key='seed') LIMIT 1`
    :await sql`SELECT id, revision, document FROM quotepilot.workspaces WHERE id=${id}`;
  if(!row || row.document.deleted) throw new StateError("没有找到这个项目。",404);
  const {meta,...doc}=row.document;
  return {...doc,id:row.id,revision:row.revision};
}
export async function GET(request:Request){
  try{
    const owner=workspaceOwner(request);
    const id=new URL(request.url).searchParams.get("id");
    if(id!==null){
      if(!z.uuid().safeParse(id).success) throw new StateError("项目编号无效。",400);
      return privateJson({project:await read(id,owner),configured:configured()});
    }
    const sql=connection();
    const rows=owner?await sql`
      SELECT id,meta,revision FROM (
        SELECT DISTINCT ON (id) id,revision,document->'meta' AS meta,updated_at
        FROM quotepilot.online_workspaces WHERE owner_key IN ('seed',${owner})
        ORDER BY id,(owner_key='seed')
      ) visible WHERE meta IS NOT NULL ORDER BY updated_at DESC`
      :await sql`SELECT id, revision, document->'meta' AS meta FROM quotepilot.workspaces ORDER BY updated_at DESC`;
    return privateJson({items:rows.map(row=>({...row.meta,id:row.id,revision:row.revision}))});
  }catch(e){return storageError(e);}
}
export async function POST(request:Request){
  try{
    const owner=workspaceOwner(request);
    const body=await readJson(request,300000);
    const sql=connection();
    if(owner)await limitOnline(sql,request,0);
    const initial=create.safeParse(body);
    if(initial.success){
      const id=crypto.randomUUID();
      const doc={...initial.data.input,rounds:[],pending:null,deliveries:{},updated:new Date().toISOString()};
      const document=workspaceDocument({...doc,id,revision:0});
      if(owner)await sql`INSERT INTO quotepilot.online_workspaces(owner_key,id,document)
        VALUES (${owner},${id},${JSON.stringify(document)}::jsonb)`;
      else await sql`INSERT INTO quotepilot.workspaces (id,document) VALUES (${id},${JSON.stringify(document)}::jsonb)`;
      return privateJson({id});
    }
    const copy=copyRequest.safeParse(body);
    if(copy.success){
      const {from,revision,title,stage}=copy.data;
      const original=await read(from,owner);
      if(original.revision!==revision)throw new StateError();
      const project=copyProject(original,title,stage);
      const inserted=owner?await sql`INSERT INTO quotepilot.online_workspaces(owner_key,id,document)
        SELECT ${owner},${project.id}::uuid,${JSON.stringify(workspaceDocument(project))}::jsonb
        WHERE (SELECT revision FROM quotepilot.online_workspaces WHERE id=${from}
          AND owner_key IN ('seed',${owner}) ORDER BY (owner_key='seed') LIMIT 1)=${revision}
        RETURNING id`
        :await sql`INSERT INTO quotepilot.workspaces (id,document)
        SELECT ${project.id}::uuid,${JSON.stringify(workspaceDocument(project))}::jsonb
        FROM quotepilot.workspaces WHERE id=${from} AND revision=${revision} RETURNING id`;
      if(!inserted.length)throw new StateError();
      return privateJson({id:project.id});
    }
    const action=edit.safeParse(body);
    if(!action.success) throw new StateError("请检查项目名称、采购需求和报价长度。",400);
    const {id,revision,mutation:m}=action.data;
    const p=await read(id,owner);
    if(p.revision!==revision) throw new StateError();
    if(m.action==="delete"){
      // An empty marker shadows the shared original and blocks late AI writes.
      const removed=owner
        ?await writeOnline(sql,owner,id,revision,{title:"",deleted:true})
        :(await sql`DELETE FROM quotepilot.workspaces WHERE id=${id} AND revision=${revision} RETURNING id`).length>0;
      if(!removed)throw new StateError();
      return privateJson({deleted:id});
    }
    if((m.action==="run" || m.action==="reply" || m.action==="add")&&!configured()) throw new StateError("请先配置 DeepSeek 密钥。",503);
    let reservation:Promise<void>|undefined;
    const project=await advance(p,m,reviewer(async (prompt,data)=>{
      // Validate first. Parallel suppliers share one reservation for the full batch.
      if(owner)await (reservation??=limitOnline(sql,request,aiUnits(m)));
      try {return await complete(prompt,data);}
      catch(e){throw new ProjectError(e instanceof ReviewError?e.message:"本轮分析失败，原有记录未更改，请检查网络后重试。");}
    }));
    const changed=owner
      ?await writeOnline(sql,owner,id,revision,workspaceDocument(project))
      :(await sql`UPDATE quotepilot.workspaces SET revision=${project.revision},updated_at=now(),
        document=${JSON.stringify(workspaceDocument(project))}::jsonb
        WHERE id=${id} AND revision=${revision} RETURNING id`).length>0;
    if(!changed)throw new StateError();
    return privateJson({project});
  }catch(e){
    if(e instanceof ProjectError) return privateJsonError(e.message);
    return storageError(e);
  }
}
function privateJsonError(error:string){return Response.json({error},{status:422});}

async function writeOnline(sql:ReturnType<typeof connection>,owner:string,id:string,revision:number,document:object){
  const rows=await sql`
    INSERT INTO quotepilot.online_workspaces AS w(owner_key,id,revision,document)
    VALUES (${owner},${id},${revision+1},${JSON.stringify(document)}::jsonb)
    ON CONFLICT (owner_key,id) DO UPDATE SET revision=excluded.revision,
      updated_at=now(),document=excluded.document WHERE w.revision=${revision}
    RETURNING id`;
  return rows.length>0;
}
