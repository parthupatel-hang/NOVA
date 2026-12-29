import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Outlet, createRootRouteWithContext } from "@tanstack/react-router";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "NOVA — Your Personal AI System" },
      { name: "description", content: "NOVA personal AI system interface." },
      { name: "author", content: "NOVA" },
    ],
  }),
  component: RootComponent,
  notFoundComponent: () => <div className="flex min-h-screen items-center justify-center bg-background text-foreground"><div className="text-center"><h1 className="text-6xl font-bold">404</h1><p className="mt-3 text-muted-foreground">NOVA route not found.</p><a href="/" className="mt-5 inline-block text-primary hover:underline">Return to NOVA</a></div></div>,
});

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return <QueryClientProvider client={queryClient}><Outlet /></QueryClientProvider>;
}
