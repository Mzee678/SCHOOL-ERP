/** Returns a message if the new password is not acceptable, or null if it is fine. */
export function validateNewPassword(password: string, confirm: string, username: string): string | null {
  if (password.length < 8) return 'Use at least 8 characters.';
  if (password !== confirm) return 'The two passwords do not match.';
  const lower = password.toLowerCase();
  if (lower === 'admin123' || lower === username.trim().toLowerCase()) return 'Choose a password different from the one you were given.';
  return null;
}
