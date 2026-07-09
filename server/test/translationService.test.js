const translationService = require('../src/services/translationService');

// We want to test `translateForRecipients`. It calls the exported `translate` function,
// wait, no, inside `translationService.js`:
//
// ```javascript
// async function translateForRecipients(text, sourceLang, targetLangs) {
//   // Deduplicate target languages
//   const uniqueLangs = [...new Set(targetLangs)];
//
//   // Translate in parallel for all unique languages
//   const translationPromises = uniqueLangs.map(async (lang) => {
//     const translated = await translate(text, sourceLang, lang);
//     return { lang, translated };
//   });
// ...
// ```
// `translate` is a local function, so we cannot directly mock `translate` using `jest.spyOn(translationService, 'translate')`
// and have `translateForRecipients` pick it up, because it references the internal `translate` binding directly.
//
// But `translate` internally calls `translateWithCache`.
// ```javascript
// const { translateWithCache } = require('../lib/translateWithCache');
// ...
// async function translate(text, sourceLang, targetLang) {
//   if (sourceLang === targetLang) return text;
//   try {
//     const res = await translateWithCache(text, targetLang, sourceLang);
//     return res.translatedText;
//   } catch (err) {
// ...
// ```
// We can mock `../lib/translateWithCache`.

jest.mock('../src/lib/translateWithCache', () => ({
  translateWithCache: jest.fn()
}));

const { translateWithCache } = require('../src/lib/translateWithCache');

describe('Translation Service - translateForRecipients', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should translate and deduplicate target languages', async () => {
    translateWithCache.mockImplementation(async (text, targetLang, sourceLang) => {
      return { translatedText: `[${targetLang}] ${text}` };
    });

    const result = await translationService.translateForRecipients('Hello', 'en', ['es', 'fr', 'es']);

    expect(result).toEqual({
      es: '[es] Hello',
      fr: '[fr] Hello'
    });

    // It should have been called only twice, deduplicating 'es'
    expect(translateWithCache).toHaveBeenCalledTimes(2);
    expect(translateWithCache).toHaveBeenCalledWith('Hello', 'es', 'en');
    expect(translateWithCache).toHaveBeenCalledWith('Hello', 'fr', 'en');
  });

  it('should assemble results correctly in a map', async () => {
    translateWithCache.mockImplementation(async (text, targetLang, sourceLang) => {
      return { translatedText: `trans-${targetLang}` };
    });

    const result = await translationService.translateForRecipients('msg', 'en', ['a', 'b', 'c']);

    expect(result).toEqual({
      a: 'trans-a',
      b: 'trans-b',
      c: 'trans-c'
    });
  });

  it('should handle empty arrays gracefully', async () => {
    const result = await translationService.translateForRecipients('msg', 'en', []);
    expect(result).toEqual({});
    expect(translateWithCache).not.toHaveBeenCalled();
  });

  it('should not call translation for target language identical to source language', async () => {
    const result = await translationService.translateForRecipients('Hello', 'en', ['en']);
    expect(result).toEqual({ en: 'Hello' });
    expect(translateWithCache).not.toHaveBeenCalled();
  });

  it('should translate in parallel', async () => {
    // We add an artificial delay to test parallel execution.
    // If they run in sequence, it takes 300ms. If in parallel, it takes ~100ms.
    translateWithCache.mockImplementation(async (text, targetLang, sourceLang) => {
      return new Promise(resolve => {
        setTimeout(() => {
          resolve({ translatedText: `[${targetLang}] ${text}` });
        }, 100);
      });
    });

    const start = Date.now();
    await translationService.translateForRecipients('Hello', 'en', ['l1', 'l2', 'l3']);
    const end = Date.now();

    const duration = end - start;
    // Should be significantly less than 300ms if parallel. Allowing a larger buffer for CI environments.
    expect(duration).toBeLessThan(250);
  });
});
