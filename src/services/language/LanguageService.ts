import { logger } from '../../utils/logger';
import { redis } from '../../lib/redis';

export class LanguageService {
  private supportedLanguages = ['en', 'hi', 'ta', 'te', 'ml', 'kn', 'bn', 'mr', 'gu'];

  public getSupportedLanguages(): string[] {
    return this.supportedLanguages;
  }

  public async hasLanguage(phoneNumber: string): Promise<boolean> {
    try {
      const lang = await redis.get<string>(`lang:${phoneNumber}`);
      return !!lang;
    } catch (error) {
      logger.error('Redis error hasLanguage', error);
      return false;
    }
  }

  public async getLanguage(phoneNumber: string): Promise<string> {
    try {
      const lang = await redis.get<string>(`lang:${phoneNumber}`);
      return lang || 'en';
    } catch (error) {
      logger.error('Redis error getLanguage', error);
      return 'en';
    }
  }

  public async saveLanguage(phoneNumber: string, language: string) {
    if (!this.supportedLanguages.includes(language)) {
      logger.warn(`Attempted to save unsupported language: ${language} for ${phoneNumber}`);
      return;
    }
    try {
      await redis.set(`lang:${phoneNumber}`, language);
      logger.info(`User Language Selected`, { phoneNumber, language });
    } catch (error) {
      logger.error('Redis error saveLanguage', error);
    }
  }

  public async changeLanguage(phoneNumber: string) {
    try {
      await redis.del(`lang:${phoneNumber}`);
      logger.info(`Language Changed/Reset`, { phoneNumber });
    } catch (error) {
      logger.error('Redis error changeLanguage', error);
    }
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
      const cacheKey = `trans:${language}:${Buffer.from(text).toString('base64').substring(0, 50)}:${context || 'none'}`;
      const cached = await redis.get<string>(cacheKey);
      if (cached) {
        return cached;
      }

      logger.info(`[AI Translation] Translating to ${language}`, { text, context });

      // Dynamically import to support Next.js / Node.js environments
      const translate = (await import('google-translate-api-x')).default;
      
      // Manual Overrides for brand names that Google Translate fails to transliterate
      const dictionaryOverrides: Record<string, Record<string, string>> = {
        'hi': {
          'Hindware': 'हिंदवेयर'
        },
        'bn': {
          'Hindware': 'হিন্ডওয়্যার'
        }
      };

      let translated = text;
      
      if (dictionaryOverrides[language] && dictionaryOverrides[language][text]) {
        translated = dictionaryOverrides[language][text];
      } else {
        const res = await translate(text, { from: 'en', to: language });
        translated = res.text;
      }

      // WhatsApp Character Limit Safety Checks
      if (context === 'button' && translated.length > 20) {
        translated = translated.substring(0, 20);
      }
      if (context === 'list' && translated.length > 24) {
        translated = translated.substring(0, 24);
      }
      
      await redis.set(cacheKey, translated);
      // Cache for 30 days (optional, here we just let it persist or rely on Redis LRU)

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
