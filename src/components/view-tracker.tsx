"use client";

import { useEffect, useRef } from "react";

import { trackView } from "@/app/actions";

/** Records one view event per mount, so the funnel counts people, not re-renders. */
export function ViewTracker({ id }: { id: string }) {
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    void trackView(id);
  }, [id]);

  return null;
}
