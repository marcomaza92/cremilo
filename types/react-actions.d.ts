import "react";

declare module "react" {
  // React accepts an async function as a form action and handles its promise, but these types list
  // only the synchronous one, which makes every server action look like a misused promise.
  interface DO_NOT_USE_OR_YOU_WILL_BE_FIRED_EXPERIMENTAL_FORM_ACTIONS {
    asyncFunctions: (formData: FormData) => Promise<void>;
  }
}
