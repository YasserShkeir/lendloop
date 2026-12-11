import { preloadQuery } from "convex/nextjs";
import type { CSSProperties } from "react";
import { api } from "@/convex/_generated/api";
import { LoanLoop } from "@/components/landing/LoanLoop";
import { Shelf } from "@/components/landing/Shelf";
import { Logo } from "@/components/Logo";
import { SignInCta } from "@/components/SignInCta";

const HEADLINE = ["Borrow what", "you need.", "Lend what", "you don’t."];

/** What each kind of visitor can see about a member. Kept in step with the Convex queries. */
const VISIBILITY = [
  { who: "Anyone", what: "The name and category of the tools that are free today. That is the whole public page." },
  { who: "Signed-in neighbors", what: "Your first name and last initial, next to the tools you lend." },
  {
    who: "The other person in a loan",
    what: "Your email, once the loan is approved and only until the tool is back.",
  },
];

export default async function LandingPage() {
  const tools = await preloadQuery(api.tools.listPublic);

  return (
    <div className="flex flex-1 flex-col bg-surface">
      <header className="bg-sun">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
          <Logo />
          <SignInCta variant="nav" />
        </div>
      </header>

      <main>
        <div className="bg-sun">
          <div className="mx-auto grid w-full max-w-6xl items-start gap-x-16 gap-y-14 px-5 pt-10 pb-20 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:pb-24">
            {/* Top-aligned, so the words hold still when the shelf beside them grows. */}
            <div className="lg:pt-12">
              <h1 className="font-display text-[clamp(2.5rem,13vw,6rem)] leading-[0.92] font-extrabold tracking-[-0.035em]">
                {HEADLINE.map((line, i) => (
                  <span key={line} className="headline-line">
                    <span style={{ "--i": i } as CSSProperties}>{line}</span>
                  </span>
                ))}
              </h1>
              <p className="mt-7 max-w-md animate-fade-up text-xl leading-snug font-medium [animation-delay:350ms]">
                A lending board for your street. List the drill gathering dust in your garage, or borrow a ladder for
                the weekend.
              </p>
              <div className="mt-9 animate-fade-up [animation-delay:450ms]">
                <SignInCta />
              </div>
            </div>

            <Shelf preloaded={tools} />
          </div>
        </div>

        <section className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 lg:py-28" aria-labelledby="loop-title">
          <h2
            id="loop-title"
            className="mb-12 font-display text-4xl font-extrabold tracking-tight sm:text-5xl lg:mb-16"
          >
            How a loan goes round
          </h2>
          <LoanLoop />
        </section>

        <section className="bg-paper" aria-labelledby="privacy-title">
          <div className="mx-auto w-full max-w-6xl px-5 py-20 sm:px-8 lg:py-24">
            <h2 id="privacy-title" className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
              Who sees what
            </h2>
            <dl className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
              {VISIBILITY.map((row) => (
                <div key={row.who} className="border-t-4 border-ink pt-5">
                  <dt className="font-display text-2xl font-bold">{row.who}</dt>
                  <dd className="mt-2 text-[17px] leading-relaxed text-muted">{row.what}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>

      <footer className="on-ink bg-ink text-white">
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
          <div className="flex flex-col items-start gap-8 py-20 lg:flex-row lg:items-center lg:justify-between">
            <p className="max-w-xl font-display text-4xl leading-none font-extrabold tracking-tight text-sun sm:text-5xl">
              Somebody on your street needs that ladder.
            </p>
            <SignInCta variant="closing" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-white/15 pt-8 pb-12 text-sm text-white/70">
            <Logo inverted />
            <p>
              A demo project built with Next.js, Clerk, Convex and n8n.{" "}
              <a
                href="https://github.com/YasserShkeir/lendloop"
                className="font-medium text-white underline decoration-white/40 underline-offset-4 hover:decoration-sun"
              >
                Read the source
              </a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
