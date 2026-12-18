import { complete } from "../../../lib/agent/complete";
import { analysisRequest, StateError } from "../../../lib/agent/actions";
import { latest } from "../../../lib/agent/contract";
import { localOnly, privateJson, readJson, storageError } from "../../../lib/agent/http";
import { loadState, saveDraft } from "../../../lib/agent/store";
import { analyze, ReviewError } from "../../../lib/agent/analyze";
import { ZodError } from "zod";

export const dynamic = "force-dynamic";
export function GET(request:Request) {
  const blocked=localOnly(request);
  if(blocked)return blocked;
  return Response.json({configured:Boolean(process.env.DEEPSEEK_API_KEY?.trim())});
}

export async function POST(request:Request) {
  const blocked=localOnly(request);
  if (blocked) return blocked;
  if (!process.env.DEEPSEEK_API_KEY?.trim()) return Response.json({error:"请配置服务端 DEEPSEEK_API_KEY。"},{status:503});
  let analyzing=false;
  try {
    const parsed=analysisRequest.safeParse(await readJson(request,100000));
    if (!parsed.success) return Response.json({error:"请检查项目、供应商和原文长度。"},{status:400});
    const {project,supplier,revision,raw}=parsed.data;
    const state=await loadState(project);
    if (state.revision!==revision || state.draft) throw new StateError();
    const previous=latest(state.entries)[supplier];
    analyzing=true;
    const result=await analyze({project,supplier,raw,version:state.version,records:previous ? {[supplier]:previous} : {}},complete);
    analyzing=false;
    return privateJson(await saveDraft(project,revision,raw,result));
  } catch (error) {
    if (!analyzing) return storageError(error);
    let message = "模型服务暂时不可用，请检查网络后重试。";
    if (error instanceof ReviewError) message = error.message;
    if (error instanceof ZodError) message = "模型字段格式不符：" + error.issues.map(issue=>issue.path.join(".")).join("、");
    if (error instanceof SyntaxError) message = "返回内容无法解析为 JSON。";
    return Response.json({error:message},{status:502});
  }
}
