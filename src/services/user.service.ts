import { prisma } from '../lib/prisma';
import { User, Prisma } from '@prisma/client';
import { SUPPORTED_LANGUAGES, SupportedLanguage } from '../constants/languages';
import { normalizePhoneNumber } from '../helpers/phone.helper';

/**
 * Finds a user by their phone number.
 * 
 * @param phoneNumber - The phone number to search for
 * @returns The user object if found, otherwise null
 */
export async function findUserByPhone(phoneNumber: string): Promise<User | null> {
  const normalizedPhone = normalizePhoneNumber(phoneNumber);
  
  return prisma.user.findUnique({
    where: {
      phoneNumber: normalizedPhone,
    },
  });
}

/**
 * Retrieves a user by their unique ID.
 * 
 * @param userId - The unique ID of the user
 * @returns The user object if found, otherwise null
 */
export async function findUserById(userId: string): Promise<User | null> {
  return prisma.user.findUnique({
    where: {
      id: userId,
    },
  });
}

/**
 * Creates a new user with the given phone number and optional name.
 * 
 * @param phoneNumber - The phone number of the new user
 * @param name - The optional name of the user
 * @returns The newly created user object
 */
export async function createUser(phoneNumber: string, name?: string): Promise<User> {
  const normalizedPhone = normalizePhoneNumber(phoneNumber);
  const cleanName = name?.trim();
  
  try {
    return await prisma.user.create({
      data: {
        phoneNumber: normalizedPhone,
        ...(cleanName && { name: cleanName }),
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        throw new Error(`User with phone number ${normalizedPhone} already exists.`);
      }
    }
    // TODO: Replace with centralized logger (e.g., Pino/Winston) for production
    console.error('[UserService:createUser] Error:', error);
    throw new Error('An unexpected error occurred while creating the user.');
  }
}

/**
 * Finds an existing user by phone number, or creates a new one if they don't exist.
 * Uses Prisma's upsert for concurrency safety.
 * Adheres to SRP: Only handles find/create, does NOT handle profile updates.
 * 
 * @param phoneNumber - The phone number to search for or create
 * @param name - The optional name to use if creating a new user
 * @returns The existing or newly created user object
 */
export async function findOrCreateUser(phoneNumber: string, name?: string): Promise<User> {
  const normalizedPhone = normalizePhoneNumber(phoneNumber);
  const cleanName = name?.trim();
  
  try {
    return await prisma.user.upsert({
      where: {
        phoneNumber: normalizedPhone,
      },
      update: {}, // Explicitly empty: We do not update existing user's profile here
      create: {
        phoneNumber: normalizedPhone,
        ...(cleanName && { name: cleanName }),
      },
    });
  } catch (error) {
    // TODO: Replace with centralized logger (e.g., Pino/Winston) for production
    console.error('[UserService:findOrCreateUser] Error:', error);
    throw new Error('An unexpected error occurred while finding or creating the user.');
  }
}

/**
 * Updates a user's name.
 * Adheres to SRP: Only updates the name if a valid, different name is provided.
 * 
 * @param userId - The ID of the user
 * @param newName - The new name to set
 * @returns The updated user object
 */
export async function updateUserName(userId: string, newName: string): Promise<User> {
  const cleanName = newName.trim();
  
  if (!cleanName) {
    throw new Error('Name cannot be empty.');
  }

  const existingUser = await findUserById(userId);

  if (!existingUser) {
    throw new Error(`User with ID ${userId} not found.`);
  }

  // Only execute a database update if the new name is different
  if (existingUser.name === cleanName) {
    return existingUser;
  }

  try {
    return await prisma.user.update({
      where: { id: userId },
      data: { name: cleanName }
    });
  } catch (error) {
    // TODO: Replace with centralized logger (e.g., Pino/Winston) for production
    console.error('[UserService:updateUserName] Error:', error);
    throw new Error('An unexpected error occurred while updating the user name.');
  }
}

/**
 * Updates the preferred language for a specific user.
 * 
 * @param userId - The unique ID of the user
 * @param language - The new preferred language code
 * @returns The updated user object
 */
export async function updatePreferredLanguage(userId: string, language: SupportedLanguage): Promise<User> {
  if (!SUPPORTED_LANGUAGES.includes(language)) {
    throw new Error(`Unsupported language: '${language}'. Supported languages are: ${SUPPORTED_LANGUAGES.join(', ')}.`);
  }

  try {
    return await prisma.user.update({
      where: {
        id: userId,
      },
      data: {
        preferredLanguage: language,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025') {
        throw new Error(`Cannot update language: User with ID ${userId} not found.`);
      }
    }
    // TODO: Replace with centralized logger (e.g., Pino/Winston) for production
    console.error('[UserService:updatePreferredLanguage] Error:', error);
    throw new Error('An unexpected error occurred while updating the language.');
  }
}
