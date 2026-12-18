import { redirect } from "next/navigation";
import { legacyIds } from "../../../lib/projects/links";
import Workspace from "./workspace";
export default async function ProjectPage({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  if(id==="sample") redirect("/projects/"+legacyIds["RFQ-001"]);
  return <Workspace key={id} id={id}/>;
}
