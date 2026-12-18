import { localOnly } from "../../../lib/agent/http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function GET(request:Request) {
  const blocked=localOnly(request);
  if(blocked)return blocked;
  const file = await readFile(join(process.cwd(), "data", "RFQ-001", "01-quotes", "A-V1.pdf"));
  return new Response(new Uint8Array(file), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="A-V1.pdf"' },
  });
}
