import { readFile } from "node:fs/promises";
import { checkedDatabase } from "./database-target.mjs";
import { purchaseHistory } from "./purchase-history.ts";
import { workspaceDocument } from "../lib/projects/model.ts";

try {
  const sql = await checkedDatabase("production");
  const ddl=await readFile(new URL("../db/003-online.sql",import.meta.url),"utf8");
  const statements=ddl.trim().split(/;\s*(?:\n|$)/).filter(Boolean);
  await sql.transaction([
    ...statements.map(statement=>sql.query(statement)),
    ...purchaseHistory().map(p=>sql`
      INSERT INTO quotepilot.online_workspaces(owner_key,id,updated_at,document)
      VALUES ('seed',${p.id},${p.updated}::date,${JSON.stringify(workspaceDocument(p))}::jsonb)
      ON CONFLICT (owner_key,id) DO NOTHING`),
  ]);
  console.log("production",await sql`SELECT id, jsonb_array_length(document->'quotes') AS quotes
    FROM quotepilot.online_workspaces WHERE owner_key='seed'`);
} catch(e) {
  console.error("线上初始化失败，请检查生产分支与 SQL。",e.code??e.name);
  process.exitCode=1;
}
