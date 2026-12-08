import { preloadQuery } from "convex/nextjs";
import { api } from "@/convex/_generated/api";
import { Logo } from "@/components/Logo";
import { PublicToolList } from "@/components/PublicToolList";
import { SignInCta } from "@/components/SignInCta";

export default async function LandingPage() {
  const tools = await preloadQuery(api.tools.listPublic);

  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <Logo />
        <SignInCta compact />
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-5">
        <section className="py-14 sm:py-20">
          <p className="mb-4 text-sm font-medium text-accent">A tool-lending board for your street</p>
          <h1 className="max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
            Borrow what you need. Lend what you don&apos;t.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted">
            List the drill sitting in your garage, borrow a ladder for the weekend, and let LendLoop handle the
            requests, approvals and reminders.
          </p>
          <div className="mt-8">
            <SignInCta />
          </div>
        </section>

        <section className="pb-20">
          <h2 className="mb-4 text-sm font-semibold text-muted">On the shelf right now</h2>
          <PublicToolList preloaded={tools} />
        </section>
      </main>

      <footer className="border-t border-line">
        <p className="mx-auto max-w-5xl px-5 py-6 text-xs text-muted">
          LendLoop is a demo project. Owners&apos; details stay private until you sign in and a loan is approved.
        </p>
      </footer>
    </div>
  );
}
