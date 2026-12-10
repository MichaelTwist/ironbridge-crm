// The sign-in limits' fixed messages (PR 30), shared by the actions and the pages.
export const CODE_LOCKED_MESSAGE =
  'Too many attempts. Wait 15 minutes, or ask for a new code later.';
export const SIGN_IN_BUSY_MESSAGE = 'Sign-in is busy, try again shortly.';
export const totpLockedMessage = (n: number) =>
  `Too many wrong codes. Try again in ${n} ${n === 1 ? 'minute' : 'minutes'}.`;
