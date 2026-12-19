/** Shortest password the app accepts. Keep the Supabase Auth setting (Authentication > Policies) the same or higher. */
export const MIN_PASSWORD_LENGTH = 8;

/** Returns a plain-words problem with the password, or null when it is acceptable. */
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters for the password.`;
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return 'Use both letters and numbers in the password.';
  return null;
}

/** Turns a Supabase password error into a friendlier line. */
export function friendlyPasswordError(message: string): string {
  if (/pwned|leaked|compromised|known to be weak|easy to guess/i.test(message)) {
    return 'That password has appeared in a known data leak or is too easy to guess. Choose a different one.';
  }
  if (/should be different|same as the old/i.test(message)) return 'Choose a password you have not used before.';
  if (/at least \d+ characters|too short|weak/i.test(message)) return message;
  return message;
}
