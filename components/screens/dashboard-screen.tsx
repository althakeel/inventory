"use client";

import { DashboardOverview } from "@/components/screens/dashboard-overview";
import { useStore } from "@/lib/store";

export function DashboardScreen() {
  const { state } = useStore();
  if (!state) return null;
  return <DashboardOverview state={state} />;
}
