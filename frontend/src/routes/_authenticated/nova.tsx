import { createFileRoute } from "@tanstack/react-router";
import { CommandCenter } from "@/components/nova/CommandCenter";
export const Route = createFileRoute("/_authenticated/nova")({
  head: () => ({ meta: [
    { title: "Command Center — NOVA" },
    { name: "description", content: "Enter NOVA, your personal AI system command center." },
    { property: "og:title", content: "Command Center — NOVA" },
    { property: "og:description", content: "Your Personal AI System command center." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ]}), component: CommandCenter,
});
