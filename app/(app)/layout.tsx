import { auth } from "@clerk/nextjs/server";
import { AppShell } from "@/components/AppShell";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();
  return <AppShell>{children}</AppShell>;
}
