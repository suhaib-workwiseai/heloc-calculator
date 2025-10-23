import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { TriangleAlert } from "lucide-react";

type SimInvalidProps = {
  /**
   * Default (as requested):
   * “At these inputs, monthly investment yield does not cover loan interest.
   *  Reduce draw amount or choose a higher-yield product.”
   */
  message?: string;
};

/**
 * Red destructive alert for invalid simulator scenarios.
 * Use when the guard detects yield < interest-only payment.
 */
export default function SimulatorInvalid({
  message = "At these inputs, monthly investment yield does not cover loan interest. Reduce draw amount or choose a higher-yield product.",
}: SimInvalidProps) {
  return (
    <Alert
      variant="destructive"
      className="border-red-300/70 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
      role="alert"
      aria-live="assertive"
    >
      <TriangleAlert className="h-4 w-4" aria-hidden />
      <AlertTitle className="font-semibold">Not viable at current inputs</AlertTitle>
      <AlertDescription className="text-sm">{message}</AlertDescription>
    </Alert>
  );
}
