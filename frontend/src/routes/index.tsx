import { createFileRoute } from "@tanstack/react-router";
import { AuthPortal } from "@/components/nova/AuthPortal";
export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "NOVA — Your Personal AI System" },
    { name: "description", content: "Enter NOVA, your personal AI system. A private, intelligent command center designed around you." },
    { property: "og:title", content: "NOVA — Your Personal AI System" },
    { property: "og:description", content: "Your private, intelligent command center." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }), component: AuthPortal,
});
