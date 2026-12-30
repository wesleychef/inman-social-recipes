/** What every server action sends back, so the browser handles them all the same way. */

export interface ActionSuccess<Data = undefined> {
  ok: true;
  /** Shown in a toast. Left out when the change is obvious on screen. */
  message?: string;
  data: Data;
}

export interface ActionFailure {
  ok: false;
  error: string;
}

export type ActionResult<Data = undefined> = ActionSuccess<Data> | ActionFailure;
