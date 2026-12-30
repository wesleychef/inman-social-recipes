/** App-wide settings that are safe to use in both server and browser code. */

export const APP_NAME = "Inman Social Recipes";

/**
 * Decides what "today" means for counts and restore points, and how times are shown.
 * Fixed rather than read from the device so the server and every phone agree.
 */
export const KITCHEN_TIME_ZONE = process.env.NEXT_PUBLIC_KITCHEN_TIME_ZONE ?? "America/New_York";
