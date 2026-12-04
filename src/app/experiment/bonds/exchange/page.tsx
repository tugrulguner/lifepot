import type { Metadata } from "next";
import BondExchange from "@/components/BondExchange";

export const metadata: Metadata = {
  title: "Energy exchange microscope · LifePot",
  description: "An opt-in paired-world experiment testing local energy transfers across active bonds.",
  alternates: { canonical: "/experiment/bonds/exchange" },
};

export default function BondExchangePage() {
  return <BondExchange />;
}
