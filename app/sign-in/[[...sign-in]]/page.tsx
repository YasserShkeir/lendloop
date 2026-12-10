import { SignIn } from "@clerk/nextjs";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";

export default function SignInPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 bg-sun px-5 py-16">
      <Logo />
      <Suspense>
        <SignIn />
      </Suspense>
    </div>
  );
}
