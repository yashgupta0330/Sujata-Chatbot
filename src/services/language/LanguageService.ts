import fs from 'fs';
import path from 'path';
import os from 'os';
import { logger } from '../../utils/logger';

// In-memory store file for languages (prevents Next.js Fast Refresh loops)
const LANG_STATE_FILE = path.join(os.tmpdir(), 'whatsapp_poc_userLanguages.json');

const globalForLanguage = global as unknown as { userLanguages?: Record<string, string> };

function loadLanguages(): Record<string, string> {
  if (globalForLanguage.userLanguages) {
    return globalForLanguage.userLanguages;
  }
  let states: Record<string, string> = {};
  try {
    if (fs.existsSync(LANG_STATE_FILE)) {
      const data = fs.readFileSync(LANG_STATE_FILE, 'utf-8');
      if (data.trim()) {
        states = JSON.parse(data);
      }
    }
  } catch (error) {
    logger.error('Error reading language state file', error);
  }
  globalForLanguage.userLanguages = states;
  return states;
}

function saveLanguages(states: Record<string, string>) {
  globalForLanguage.userLanguages = states;
  try {
    fs.writeFileSync(LANG_STATE_FILE, JSON.stringify(states, null, 2));
  } catch (error) {
    logger.error('Error writing language state file', error);
  }
}

export class LanguageService {
  private supportedLanguages = ['en', 'hi', 'gu', 'mr'];

  public getSupportedLanguages(): string[] {
    return this.supportedLanguages;
  }

  public hasLanguage(phoneNumber: string): boolean {
    const states = loadLanguages();
    return !!states[phoneNumber];
  }

  public getLanguage(phoneNumber: string): string {
    const states = loadLanguages();
    return states[phoneNumber] || 'en';
  }

  public saveLanguage(phoneNumber: string, language: string) {
    if (!this.supportedLanguages.includes(language)) {
      logger.warn(`Attempted to save unsupported language: ${language} for ${phoneNumber}`);
      return;
    }
    const states = loadLanguages();
    states[phoneNumber] = language;
    saveLanguages(states);
    logger.info(`User Language Selected`, { phoneNumber, language });
  }

  public changeLanguage(phoneNumber: string) {
    const states = loadLanguages();
    delete states[phoneNumber];
    saveLanguages(states);
    logger.info(`Language Changed/Reset`, { phoneNumber });
  }

  /**
   * Translates English text to the target language dynamically.
   * @param text The English text to translate
   * @param language The target language code
   * @param context Used to enforce length constraints (buttons <= 20 chars, list titles <= 24 chars)
   */
  public async translate(text: string, language: string, context?: 'text' | 'button' | 'list'): Promise<string> {
    if (language === 'en' || !text) {
      return text;
    }

    try {
      logger.info(`[AI Translation] Translating to ${language}`, { text, context });

      // Dynamically import to support Next.js / Node.js environments
      const translate = (await import('google-translate-api-x')).default;
      
      const res = await translate(text, { from: 'en', to: language });
      let translated = res.text;

      // WhatsApp Character Limit Safety Checks
      if (context === 'button' && translated.length > 20) {
        translated = translated.substring(0, 20);
      }
      if (context === 'list' && translated.length > 24) {
        translated = translated.substring(0, 24);
      }
      
      return translated;
    } catch (error) {
      logger.error('Translation error', error);
      // Fallback to English if translation fails
      let fallback = text;
      if (context === 'button' && fallback.length > 20) fallback = fallback.substring(0, 20);
      if (context === 'list' && fallback.length > 24) fallback = fallback.substring(0, 24);
      return fallback;
    }
  }

  /**
   * Translates text from the user's language back to English.
   */
  public async translateToEnglish(text: string, fromLanguage: string): Promise<string> {
    if (fromLanguage === 'en' || !text) {
      return text;
    }

    try {
      logger.info(`[AI Translation] Translating to English`, { text, fromLanguage });

      // Dynamically import to support Next.js / Node.js environments
      const translate = (await import('google-translate-api-x')).default;
      
      const res = await translate(text, { from: fromLanguage, to: 'en' });
      return res.text;
    } catch (error) {
      logger.error('Reverse translation error', error);
      return text;
    }
  }
}
