import { Button } from "@/components/ui/button";

import { switchCookView } from "../actions";

/** Reminds a manager that this device is showing the cooks' view, and switches it back. */
export function CookViewBar() {
  return (
    <form
      action={switchCookView.bind(null, false)}
      className="flex items-center justify-between gap-3 rounded-xl bg-primary py-1.5 pr-2 pl-3.5 text-[13px] text-primary-foreground"
    >
      <span>
        <strong className="font-semibold">Cook view.</strong> This is all your cooks will see.
      </span>
      <Button size="sm" className="bg-foreground text-white hover:bg-foreground/90">
        Back to manager
      </Button>
    </form>
  );
}
