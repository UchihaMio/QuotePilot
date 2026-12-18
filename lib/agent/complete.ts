import { ReviewError } from "./analyze.ts";

export async function complete(system:string,data:unknown) {
  const response = await fetch("https://api.deepseek.com/chat/completions",{
    method:"POST",signal:AbortSignal.timeout(180000),
    headers:{"Content-Type":"application/json",Authorization:"Bearer " + process.env.DEEPSEEK_API_KEY},
    body:JSON.stringify({
      model:process.env.DEEPSEEK_MODEL || "deepseek-flash",
      thinking:{type:"enabled"},reasoning_effort:"high",
      response_format:{type:"json_object"},max_tokens:16384,
      messages:[{role:"system",content:system},{role:"user",content:JSON.stringify(data)}],
    }),
  });
  if (!response.ok) throw new ReviewError("DeepSeek 请求失败（HTTP " + response.status + "），请检查密钥、模型和额度。");
  const choice = (await response.json()).choices?.[0];
  if (choice?.finish_reason !== "stop" || !choice.message?.content?.trim()) throw new ReviewError("模型返回空白或不完整，请重试。");
  return JSON.parse(choice.message.content);
}
