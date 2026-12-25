import type { Metadata } from "next";
import { Concert } from "@/ambient/Concert";

export const metadata: Metadata = {
  title: "Jamming Ambient",
  description: "An endless lakeside post-rock concert played by eleven hand-drawn animals.",
};

export default function AmbientPage() {
  return <Concert />;
}
