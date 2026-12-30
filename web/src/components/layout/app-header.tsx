import Link from "next/link";

import { APP_NAME } from "@/config";
import { MicrophoneButton } from "@/features/voice/components/microphone-button";

export function AppHeader() {
  return (
    <div className="flex items-center gap-3">
      <Link href="/recipes" className="flex-1 text-xl font-semibold tracking-tight">
        {APP_NAME}
      </Link>
      <MicrophoneButton />
    </div>
  );
}
