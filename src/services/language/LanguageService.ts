import fs from 'fs';
import path from 'path';
import os from 'os';
import { logger } from '../../utils/logger';

// In-memory store file for languages (prevents Next.js Fast Refresh loops)
const LANG_STATE_FILE = path.join(os.tmpdir(), 'whatsapp_poc_userLanguages.json');

function loadLanguages(): Record<string, string> {
  try {
    if (fs.existsSync(LANG_STATE_FILE)) {
      const data = fs.readFileSync(LANG_STATE_FILE, 'utf-8');
      return JSON.parse(data);
    }
  } catch (error) {
    logger.error('Error reading language state file', error);
  }
  return {};
}

function saveLanguages(states: Record<string, string>) {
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

    // --- MOCK AI TRANSLATION ---
    // Here is where you will eventually call OpenAI:
    // const response = await openai.chat.completions.create({
    //   messages: [{ role: 'system', content: `Translate to ${language}. If context is button, keep under 20 chars.` }, { role: 'user', content: text }]
    // })
    // return response.choices[0].message.content;

    logger.info(`[Mock AI] Translating to ${language}`, { text, context });

    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 500));
    
    const translated = `[${language}] ${text}`;
    
    if (context === 'button' && translated.length > 20) {
      return translated.substring(0, 20);
    }
    if (context === 'list' && translated.length > 24) {
      return translated.substring(0, 24);
    }
    
    return translated;
  }
}
