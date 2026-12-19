import { handle, HttpError } from "@/lib/server/auth";

/**
 * Sign-up now happens on the main website. Interns register and get their internship
 * approved on codesprintlabs.com, then sign in here with the same account.
 */
export const POST = handle(async () => {
  throw new HttpError(410, "Create your account on codesprintlabs.com, then sign in here with the same email and password.");
});
