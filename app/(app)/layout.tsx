import { Suspense, type ReactNode } from "react";
import { Shell } from "@/components/shell/shell";
import { Splash } from "@/components/splash";

export default function AppLayout({ children }: { children: ReactNode }) {
  // The session and the language cookie are read at request time, so the
  // shell streams in behind the splash.
  return (
    <Suspense fallback={<Splash />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
