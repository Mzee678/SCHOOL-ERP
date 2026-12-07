import { config } from './config';

/** Supabase logins need an email, so a username becomes username@<domain> behind the scenes. */
export const usernameToEmail = (username: string): string => `${username.trim().toLowerCase()}@${config.emailDomain}`;

export const isValidUsername = (username: string): boolean => /^[A-Za-z0-9_.-]{3,30}$/.test(username.trim());

export function friendlyAuthError(message: string): string {
  if (/invalid login/i.test(message)) return 'Wrong username or password.';
  if (/rate limit/i.test(message)) return 'Too many tries. Wait a minute and try again.';
  if (/invalid/i.test(message) && /email/i.test(message)) return 'Supabase rejected the hidden email address. Check the email domain setting.';
  return message;
}
