import { QueryClient } from "@tanstack/react-query";

/** The app's query client (App.tsx). */
export const createQueryClient = () => new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
    // TRAK-942 (J4): TanStack's default parks a save made offline until the connection is back, so its button spun with
    // no message. "always" sends it at once: offline it fails, and the form shows its own error and keeps what was typed.
    mutations: { networkMode: "always" },
  },
});
