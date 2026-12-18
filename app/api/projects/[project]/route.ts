import { command } from "../../../../lib/agent/actions";
import { projectIds } from "../../../../lib/agent/contract";
import { localOnly, privateJson, readJson, storageError } from "../../../../lib/agent/http";
import { applyAction, loadState } from "../../../../lib/agent/store";

export const dynamic="force-dynamic";
async function handle(request:Request,{params}:{params:Promise<{project:string}>}) {
  const blocked=localOnly(request);
  if (blocked) return blocked;
  const id=projectIds.safeParse((await params).project);
  if (!id.success) return Response.json({error:"项目不存在。"},{status:404});
  try {
    if (request.method==="GET") return privateJson(await loadState(id.data));
    const action=command.safeParse(await readJson(request,6000000));
    if (!action.success) return Response.json({error:"请检查提交字段或历史记录格式。"},{status:400});
    return privateJson(await applyAction(id.data,action.data));
  } catch (error) { return storageError(error); }
}
export {handle as GET,handle as POST};
