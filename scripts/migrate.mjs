import { readFile } from "node:fs/promises";
import { checkedDatabase } from "./database-target.mjs";
import { needs, projectIds } from "../lib/agent/contract.ts";

try {
  const sql = await checkedDatabase("development");
  const migrations = ["001-review.sql","002-workspaces.sql"];
  const file = (await Promise.all(migrations.map(name =>
    readFile(new URL("../db/" + name, import.meta.url),"utf8")))).join("\n");
  const statements = file.trim().split(/;\s*(?:\n|$)/).filter(Boolean);
  await sql.transaction([
    ...statements.map(statement => sql.query(statement)),
    ...projectIds.options.map(id => sql`
      INSERT INTO quotepilot.projects (id, requirement) VALUES (${id}, ${JSON.stringify(needs(id))}::jsonb)
      ON CONFLICT (id) DO NOTHING`),
  ]);
  console.log("development", await sql`SELECT table_name FROM information_schema.tables
    WHERE table_schema='quotepilot' ORDER BY table_name`,
    await sql`SELECT id, version FROM quotepilot.projects ORDER BY id`);
} catch (error) {
  console.error("迁移失败，请核对本地连接及 SQL。", error.code ?? error.name);
  process.exitCode = 1;
}
