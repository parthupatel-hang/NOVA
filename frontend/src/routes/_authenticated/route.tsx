import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { hasLocalSession } from "@/lib/nova-auth";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: () => {
    if (typeof window !== "undefined" && !hasLocalSession()) {
      throw redirect({ to: "/auth" });
    }
  },
  component: () => <Outlet />,
});
