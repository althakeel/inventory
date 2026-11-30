"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Splash } from "@/components/ui";
import { useStore } from "@/lib/store";

export default function Home() {
  const { ready, state } = useStore();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    router.replace(state?.session ? "/dashboard" : "/login");
  }, [ready, state, router]);

  return <Splash />;
}
