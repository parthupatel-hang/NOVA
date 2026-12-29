import { createFileRoute } from "@tanstack/react-router";
import { AuthPortal } from "@/components/nova/AuthPortal";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [
    { title: "Sign in — NOVA" },
    { name: "description", content: "Sign in or create your NOVA account to enter your personal AI command center." },
    { property: "og:title", content: "Sign in — NOVA" },
    { property: "og:description", content: "Access NOVA, Your Personal AI System." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AuthPortal,
});
