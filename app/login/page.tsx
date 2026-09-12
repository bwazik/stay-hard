import { redirect } from "next/navigation";

import { getCurrentParticipant } from "@/lib/auth/actions";
import { LoginForm } from "./login-form";

// Authenticated users have no business staying on the login page.
export default async function LoginPage() {
  const participant = await getCurrentParticipant();
  if (participant) {
    redirect("/home");
  }
  return (
    <div className="pt-[calc(4rem+env(safe-area-inset-top))] pb-8 px-2 w-full">
      <div className="w-full">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-black tracking-tighter text-banhafade-accent mb-2">
            Stay Hard
          </h1>
          <p className="text-gray-600 dark:text-gray-300">
            سجّل الدخول باليوزرنيم والرقم السري
          </p>
        </div>
        <LoginForm />
      </div>
    </div>
  );
}
