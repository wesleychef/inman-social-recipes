import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { UserFacingError } from "./errors";

/**
 * Cook view hides prices, inventory and editing on a shared kitchen tablet.
 *
 * It is a display mode, not security: anyone can switch it off. When sign-in is added,
 * change `isCookView` to look at the signed-in person's role. Every page and every action
 * already goes through this file.
 */
const COOK_VIEW_COOKIE = "cook-view";
const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

export async function isCookView(): Promise<boolean> {
  return (await cookies()).has(COOK_VIEW_COOKIE);
}

export async function setCookView(isOn: boolean): Promise<void> {
  const cookieStore = await cookies();
  if (isOn) {
    cookieStore.set(COOK_VIEW_COOKIE, "on", {
      httpOnly: true,
      sameSite: "lax",
      maxAge: ONE_YEAR_IN_SECONDS,
    });
  } else {
    cookieStore.delete(COOK_VIEW_COOKIE);
  }
}

/** Call at the top of any page cooks shouldn't see. */
export async function requireManagerPage(): Promise<void> {
  if (await isCookView()) redirect("/recipes");
}

/** Called before every change. */
export async function assertCanEdit(): Promise<void> {
  if (await isCookView()) throw new UserFacingError("Cooks can’t change anything here");
}
