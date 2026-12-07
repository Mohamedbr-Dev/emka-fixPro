import { redirect } from "next/navigation";

// A report is now written from the list.
export default function NewReport() {
  redirect("/pages/rapports");
}
