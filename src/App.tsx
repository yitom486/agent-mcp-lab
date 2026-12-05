import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { ThemeProvider } from "next-themes";
import { WorkbenchShell } from "@/components/teaching/WorkbenchShell";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false}>
      <QueryClientProvider client={queryClient}>
        <MotionConfig reducedMotion="user">
          <WorkbenchShell />
        </MotionConfig>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
