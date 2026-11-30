import type { Metadata } from "next";
import BondHabitat from "@/components/BondHabitat";
export const metadata: Metadata = { title: "Bond habitat · LifePot", description: "A local fixed-rule artificial-life bond experiment.", alternates: { canonical: "/experiment/bonds" } };
export default function BondHabitatPage() { return <BondHabitat />; }
