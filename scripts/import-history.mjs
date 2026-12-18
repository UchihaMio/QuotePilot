import { checkedDatabase } from "./database-target.mjs";
import { purchaseHistory } from "./purchase-history.ts";
import { workspaceDocument } from "../lib/projects/model.ts";

try {
  const sql = await checkedDatabase("development");
  const projects=purchaseHistory();
  const original=purchaseHistory(false);
  // Upgrade only pristine imports. Never replace a user's edits or a later review.
  const result=await sql.transaction(projects.map((p,i)=>sql`
    INSERT INTO quotepilot.workspaces(id,updated_at,document)
    VALUES (${p.id},${p.updated}::date,${JSON.stringify(workspaceDocument(p))}::jsonb)
    ON CONFLICT (id) DO UPDATE SET document=EXCLUDED.document, revision=workspaces.revision+1
    WHERE workspaces.revision=0 AND workspaces.document=${JSON.stringify(workspaceDocument(original[i]))}::jsonb
    RETURNING id`));
  console.log("新增或扩充项目",result.flat().length,"保留已有项目",projects.length-result.flat().length);
} catch(error) {
  console.error("导入失败，请检查 development 分支、项目表与原始资料。",error.code??error.name);
  process.exitCode=1;
}
