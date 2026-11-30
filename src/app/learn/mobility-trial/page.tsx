import type { Metadata } from "next";
import { MobilityTrial } from "@/components/MobilityTrial";

export const metadata: Metadata = { title: "Mobility family experiment · LifePot", description: "Play a fixed-rule, matched-seed grazer mobility experiment." };
import { StudyResults } from "./StudyResults";
export default function MobilityTrialPage() { return <main><MobilityTrial /><StudyResults /></main>; }
