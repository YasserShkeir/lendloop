import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";

export default function SignUpPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 bg-sun px-5 py-16">
      <Logo />
      <Suspense>
        <SignUp />
      </Suspense>
    </div>
  );
}
