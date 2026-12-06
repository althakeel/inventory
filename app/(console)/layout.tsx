import { Suspense } from "react";
import { AppShell } from "@/components/shell";
import { Splash } from "@/components/ui";

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Splash />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
