"use client";

import { useEffect } from "react";
import { trackVisit } from "../lib/stats";

export default function StatsTracker() {
  useEffect(() => { trackVisit(); }, []);
  return null;
}
