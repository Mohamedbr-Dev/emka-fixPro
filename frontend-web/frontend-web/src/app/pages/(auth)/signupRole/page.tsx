import { redirect } from "next/navigation";

// The role is now chosen on the sign-up form itself.
export default function SignupRole() {
  redirect("/pages/signupRegister");
}
