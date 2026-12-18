import { redirect } from "next/navigation";
import { legacyIds } from "../../lib/projects/links";

export default function PreviousProject() {
  redirect("/projects/"+legacyIds["RFQ-002"]);
}
