"use client";

import { useEffect } from "react";
import { initFirebaseAnalytics } from "@/lib/firebase";

/** Starts Firebase Analytics once in the browser. Renders nothing. */
export function FirebaseAnalytics() {
  useEffect(() => {
    void initFirebaseAnalytics().catch(() => {
      // Analytics is optional; never break the app if it fails to start.
    });
  }, []);
  return null;
}
