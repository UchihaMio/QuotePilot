import { neon } from "@neondatabase/serverless";
import { needs, type Analysis, type ProjectId, type ReviewState } from "./contract.ts";
import { StateError, validateAction, type Command } from "./actions.ts";

function connection() {
  if (!process.env.DATABASE_URL) throw new StateError("请配置服务端数据库连接。",503);
  return neon(process.env.DATABASE_URL);
}

export async function loadState(id:ProjectId):Promise<ReviewState> {
  const sql=connection();
  const [row]=await sql`
    SELECT p.version, p.revision, p.requirement = ${JSON.stringify(needs(id))}::jsonb AS matches,
      d.analysis || jsonb_build_object('id',d.id,'raw',d.raw,'version',d.base_version+1) AS draft,
      COALESCE((SELECT jsonb_agg(r.analysis || jsonb_build_object(
        'version',r.version,'raw',r.raw,'time',r.confirmed_at,'reviewed',r.reviewed) ORDER BY r.version)
        FROM quotepilot.reviews r WHERE r.project_id=p.id),'[]') AS entries,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('supplier',s.supplier,'reason',s.reason,
        'version',s.version,'time',s.decided_at) ORDER BY s.id DESC)
        FROM quotepilot.decisions s WHERE s.project_id=p.id),'[]') AS decisions
    FROM quotepilot.projects p LEFT JOIN quotepilot.drafts d ON d.project_id=p.id
    WHERE p.id=${id}`;
  if (!row || !row.matches) throw new StateError("项目需求与当前规则不一致，请核对数据库。",503);
  return {version:row.version,revision:row.revision,draft:row.draft,entries:row.entries,decisions:row.decisions};
}

// A successful revision check and the corresponding write are one SQL statement.
export async function saveDraft(id:ProjectId,revision:number,raw:string,analysis:Analysis) {
  const sql=connection();
  const rows=await sql`
    WITH changed AS (
      UPDATE quotepilot.projects SET revision=revision+1
      WHERE id=${id} AND revision=${revision} AND NOT EXISTS (
        SELECT 1 FROM quotepilot.drafts WHERE project_id=${id})
      RETURNING id,version
    )
    INSERT INTO quotepilot.drafts (project_id,base_version,raw,analysis)
    SELECT id,version,${raw},${JSON.stringify(analysis)}::jsonb FROM changed RETURNING id`;
  if (!rows.length) throw new StateError();
  return loadState(id);
}

export async function applyAction(id:ProjectId,action:Command) {
  const state=await loadState(id);
  validateAction(id,state,action);
  const sql=connection();
  const {revision}=action;
  let rows;
  if (action.action==="decide") {
    rows=await sql`
      WITH changed AS (
        UPDATE quotepilot.projects SET revision=revision+1 WHERE id=${id} AND revision=${revision}
        RETURNING id,version
      )
      INSERT INTO quotepilot.decisions(project_id,version,supplier,reason)
      SELECT id,version,${action.supplier},${action.reason} FROM changed RETURNING version`;
  } else if (action.action==="import") {
    rows=await sql`
      WITH changed AS (
        UPDATE quotepilot.projects SET revision=revision+${action.entries.length},version=${action.entries.length}
        WHERE id=${id} AND version=0 AND revision=${revision} RETURNING id
      )
      INSERT INTO quotepilot.reviews(project_id,version,raw,analysis,reviewed,confirmed_at)
      SELECT id,(e->>'version')::integer,e->>'raw',e - ARRAY['version','raw','reviewed','time'],
        e->'reviewed',(e->>'time')::timestamptz
      FROM changed CROSS JOIN jsonb_array_elements(${JSON.stringify(action.entries)}::jsonb) e
      RETURNING version`;
  } else {
    const confirm=action.action==="confirm";
    rows=await sql`
      WITH changed AS (
        UPDATE quotepilot.projects p SET revision=revision+1, version=version+${confirm ? 1 : 0}
        WHERE p.id=${id} AND p.revision=${revision} AND EXISTS (
          SELECT 1 FROM quotepilot.drafts WHERE project_id=p.id AND id=${action.draftId} AND base_version=p.version)
        RETURNING p.id,p.version
      ), removed AS (
        DELETE FROM quotepilot.drafts d USING changed c WHERE d.project_id=c.id AND d.id=${action.draftId}
        RETURNING d.project_id,d.id,d.raw,d.analysis,c.version
      ), saved AS (
        INSERT INTO quotepilot.reviews(project_id,version,draft_id,raw,analysis,reviewed)
        SELECT project_id,version,id,raw,analysis,${JSON.stringify(confirm ? action.reviewed : null)}::jsonb
        FROM removed WHERE ${confirm} RETURNING version
      ) SELECT version FROM removed`;
  }
  if (!rows.length) throw new StateError();
  return loadState(id);
}
