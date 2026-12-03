import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";

export const CHECKOUT_MESSAGE = "Online checkout isn't configured yet";

/** Disabled on purpose: no billing provider is configured, so we never fake an upgrade. */
export function UpgradeButton({ planName }: { planName: string }) {
  return (
    <Tooltip content={`${CHECKOUT_MESSAGE}. Plans can't be purchased in-app at the moment.`}>
      <span tabIndex={0} role="button" aria-disabled="true" className="block w-full rounded-md" aria-label={`Upgrade to ${planName} unavailable: ${CHECKOUT_MESSAGE}`}>
        <Button className="w-full" disabled aria-hidden tabIndex={-1}>
          <Lock /> Upgrade to {planName}
        </Button>
      </span>
    </Tooltip>
  );
}
