import { z } from "zod";
import { checkFacts, evaluate, explanation, extraction, facts, latest, type ProjectId, type ReviewState } from "./contract.ts";
import { input } from "./analyze.ts";

const revision = z.int().nonnegative();
const draftId = z.uuid();
const supplier = input.shape.supplier;
export const analysisRequest = input.omit({records:true,version:true}).extend({revision});
const legacyEntry = z.strictObject({
  ...extraction.shape,...explanation.shape,supplierId:supplier,merged:facts,
  raw:input.shape.raw,version:z.int().positive(),reviewed:facts,time:z.iso.datetime(),
});
export const command = z.discriminatedUnion("action",[
  z.strictObject({action:z.literal("confirm"),revision,draftId,reviewed:facts,acknowledged:z.boolean()}),
  z.strictObject({action:z.literal("cancel"),revision,draftId}),
  z.strictObject({action:z.literal("decide"),revision,supplier,reason:z.string().trim().min(1).max(1000)}),
  z.strictObject({action:z.literal("import"),revision,entries:z.array(legacyEntry).min(1).max(100)}),
]);
export type Command = z.infer<typeof command>;

export class StateError extends Error {
  status:number;
  constructor(message="项目已变更，请刷新后核对最新记录。",status=409) {
    super(message);
    this.status=status;
  }
}
export function validateAction(id:ProjectId,state:ReviewState,action:Command) {
  if (action.revision!==state.revision) throw new StateError();
  if (action.action==="import") {
    if (state.version || state.draft) throw new StateError("仅空项目可导入历史。");
    if (action.entries.some((entry,i)=>entry.version!==i+1 ||
        (id==="RFQ-002" && entry.supplierId==="D") || checkFacts(id,entry.reviewed).length)) {
      throw new StateError("本机历史与采购需求或版本不匹配。",400);
    }
    return;
  }
  if (action.action==="decide") {
    if (state.draft) throw new StateError("请先处理待审草稿。");
    const eligible=evaluate(id,latest(state.entries)).some(row=>row.supplier===action.supplier && row.status==="eligible");
    if (!eligible) throw new StateError("只能选择本版合格的供应商。",400);
    return;
  }
  if (!state.draft || state.draft.id!==action.draftId || state.draft.version!==state.version+1) throw new StateError();
  if (action.action==="confirm") {
    if (state.draft.conflicts.length && !action.acknowledged) throw new StateError("请先核实冲突。",400);
    if (checkFacts(id,action.reviewed).length) throw new StateError("审核字段不完整或格式错误。",400);
  }
}
