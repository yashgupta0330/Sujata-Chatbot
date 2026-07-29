// Define supported languages for validation
export const SUPPORTED_LANGUAGES = ['en', 'hi', 'gu', 'mr'] as const;
export type SupportedLanguage = typeof SUPPORTED_LANGUAGES[number];
