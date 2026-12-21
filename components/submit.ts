import type { FormEvent } from "react";

// Submit a form to a handler without React 19's automatic form reset, so what someone typed
// stays in place when the server answers with an error. Forms clear themselves on success.
export const submitWith = (fn: (fd: FormData) => void) => (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  fn(new FormData(e.currentTarget));
};
