import { redirect } from "next/navigation";

/** There is no developer login. Old links open the team chooser. */
export default function DeveloperLoginPage() {
  redirect("/developer/teams");
}
