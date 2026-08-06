/**
 * Egyptian mobile numbers, normalised to E.164 for storage.
 *
 * National form is 01X XXXX XXXX (11 digits); the valid mobile prefixes are
 * 010 Vodafone, 011 Etisalat, 012 Orange, 015 WE. E.164 is +20 followed by the
 * 10 digits after the trunk zero.
 *
 * Customers type these every way imaginable, so accept spaces, dashes,
 * parentheses, a leading 00 or +, with or without the trunk zero.
 */
const NATIONAL = /^1[0125]\d{8}$/;

export function normaliseEgyptianMobile(input: string): string | null {
  // Keep digits only; a leading + carries no information once we branch on
  // length and prefix below.
  const digits = input.replace(/\D/g, "");
  if (!digits) return null;

  let national: string;
  if (digits.startsWith("0020")) national = digits.slice(4);
  else if (digits.startsWith("00")) national = digits.slice(2).replace(/^20/, "");
  else if (digits.startsWith("20")) national = digits.slice(2);
  else national = digits;

  // Drop the trunk zero if it survived any of the branches above.
  if (national.startsWith("0")) national = national.slice(1);

  if (!NATIONAL.test(national)) return null;
  return `+20${national}`;
}

/** "+201001234567" -> "+20 100 123 4567", for display in the admin detail view. */
export function formatEgyptianMobile(e164: string): string {
  const n = e164.replace(/^\+20/, "");
  if (!NATIONAL.test(n)) return e164;
  return `+20 ${n.slice(0, 3)} ${n.slice(3, 6)} ${n.slice(6)}`;
}
