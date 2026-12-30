/**
 * An error whose message is written for the person using the app, such as "Pick a date."
 * Any other error is logged and shown as a general "that didn't save" message.
 */
export class UserFacingError extends Error {}
