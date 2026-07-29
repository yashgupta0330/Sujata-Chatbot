/**
 * Validates if a given string is a valid numeric phone number.
 * Assumes a minimum of 10 and maximum of 15 digits (standard E.164 without '+').
 * 
 * @param phoneNumber - The raw phone number string
 * @returns boolean indicating validity
 */
export function isValidPhoneNumber(phoneNumber: string): boolean {
  return /^\d{10,15}$/.test(phoneNumber);
}

/**
 * Normalizes a phone number by removing all non-numeric characters.
 * 
 * @param phoneNumber - The raw phone number string
 * @returns The normalized phone number string
 * @throws Error if the resulting phone number is invalid
 */
export function normalizePhoneNumber(phoneNumber: string): string {
  if (!phoneNumber) throw new Error('Phone number cannot be empty.');
  
  // Strip all non-numeric characters
  const normalized = phoneNumber.replace(/\D/g, '');
  
  if (!isValidPhoneNumber(normalized)) {
    throw new Error('Invalid phone number format. Must contain 10-15 digits.');
  }

  return normalized;
}
