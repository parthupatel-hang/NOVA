import { createFileRoute } from "@tanstack/react-router";
import { AuthPortal } from "@/components/nova/AuthPortal";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [
    { title: "Reset password — NOVA" },
    { name: "description", content: "Choose a new password for your NOVA account." },
    { property: "og:title", content: "Reset password — NOVA" },
    { property: "og:description", content: "Securely reset your NOVA password." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: () => <AuthPortal initialView="reset" />,
});
