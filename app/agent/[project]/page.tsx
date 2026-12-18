import { redirect } from "next/navigation";
import { legacyIds } from "../../../lib/projects/links";

export default async function PreviousAgent({params}:{params:Promise<{project:string}>}) {
  const {project}=await params;
  if(project==="RFQ-001" || project==="RFQ-002") redirect("/projects/"+legacyIds[project]);
  redirect("/");
}
