import { StateError } from "./actions.ts";

export function localOnly(request:Request) {
  const host=request.headers.get("host") ?? "";
  const origin=request.headers.get("origin");
  if (process.env.VERCEL || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
      (origin && origin!=="http://"+host && origin!=="https://"+host) ||
      request.headers.get("sec-fetch-site")==="cross-site" ||
      (request.method==="POST" && request.headers.get("content-type")?.split(";")[0]!=="application/json")) {
    return Response.json({error:"仅限本机工作台访问。"},{status:403});
  }
}
export async function readJson(request:Request,limit:number) {
  const body=await request.text();
  if (body.length>limit) throw new StateError("请求过长。",413);
  try { return JSON.parse(body); }
  catch { throw new StateError("请求格式错误。",400); }
}
export function storageError(error:unknown) {
  if (error instanceof StateError) return Response.json({error:error.message},{status:error.status});
  return Response.json({error:"数据库访问失败，请刷新核对保存状态。请勿重复提交分析。"},{status:503});
}
export function privateJson(value:unknown) {
  return Response.json(value,{headers:{"Cache-Control":"private, no-store"}});
}
