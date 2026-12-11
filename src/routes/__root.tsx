import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import { AccountProvider } from "../hooks/useAccount";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";

import { processAnalyticsQueue } from "../lib/analytics";


function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#1f7a4d" },
      { title: "AskTeacha — Your AI Teacher for WAEC, NECO & JAMB" },
      {
        name: "description",
        content:
          "AskTeacha is a personal AI teacher for Nigerian SS1–SS3 students preparing for WAEC, NECO and JAMB.",
      },
      { property: "og:title", content: "AskTeacha — Your AI Teacher for WAEC, NECO & JAMB" },
      {
        property: "og:description",
        content: "Ask any question with text, voice or a photo and get a step-by-step lesson.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "twitter:title", content: "AskTeacha — Your AI Teacher for WAEC, NECO & JAMB" },
      { name: "description", content: "AskTeacha is an AI learning assistant for Nigerian students preparing for WAEC, NECO, and JAMB." },
      { property: "og:description", content: "AskTeacha is an AI learning assistant for Nigerian students preparing for WAEC, NECO, and JAMB." },
      { name: "twitter:description", content: "AskTeacha is an AI learning assistant for Nigerian students preparing for WAEC, NECO, and JAMB." },
      { property: "og:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/2oOOIF9VvtfpyW63hWM0Rywjt9i1/social-images/social-1780774481081-1000546385.webp" },
      { name: "twitter:image", content: "https://storage.googleapis.com/gpt-engineer-file-uploads/2oOOIF9VvtfpyW63hWM0Rywjt9i1/social-images/social-1780774481081-1000546385.webp" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap",
      },
      { rel: "stylesheet", href: appCss },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  useEffect(() => {
    void processAnalyticsQueue();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AccountProvider>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
      </AccountProvider>
    </QueryClientProvider>
  );
}

