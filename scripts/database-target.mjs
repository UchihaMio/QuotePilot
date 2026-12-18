import { neon } from "@neondatabase/serverless";

// Verify the actual database before running any schema or seed writes.
export async function checkedDatabase(environment) {
  const online = environment === "production";
  if (!online && environment !== "development") throw new Error("未知的数据库环境");
  const expected = (online ? process.env.NEON_PRODUCTION_BRANCH_ID : process.env.NEON_BRANCH_ID)?.trim();
  const url = online ? process.env.PRODUCTION_DATABASE_URL_UNPOOLED : process.env.DATABASE_URL_UNPOOLED;
  if (!url || !expected || !expected.startsWith("br-")) throw new Error("请配置直连地址和目标分支 ID");
  if (process.env.NEON_BRANCH_ID?.trim() === process.env.NEON_PRODUCTION_BRANCH_ID?.trim()) {
    throw new Error("开发和线上分支不能相同");
  }
  const sql = neon(url);
  const [target] = await sql`SELECT current_setting('neon.branch_id',true) AS id, current_database() AS db`;
  if (target.id !== expected || (online && target.db !== "neondb")) {
    throw new Error("实际数据库与目标不符");
  }
  return sql;
}
