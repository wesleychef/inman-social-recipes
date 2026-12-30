"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { setCookView } from "@/server/access";

/** Switches this device between the manager's view and the cooks' view. */
export async function switchCookView(isOn: boolean): Promise<void> {
  await setCookView(isOn);
  revalidatePath("/", "layout");
  redirect("/recipes");
}
