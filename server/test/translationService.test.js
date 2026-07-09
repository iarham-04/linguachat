const { translateWithCache } = require('../src/lib/translateWithCache');
const translationService = require('../src/services/translationService');

// Mock translateWithCache
jest.mock('../src/lib/translateWithCache', () => ({
  translateWithCache: jest.fn()
}));

describe('TranslationService', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('translate', () => {
    it('should use raw translator when cache layer fails', async () => {
      // Setup: Mock translateWithCache to throw an error
      const mockError = new Error('Redis connection failed');
      translateWithCache.mockRejectedValueOnce(mockError);

      // Setup: Mock getTranslator to return a mock object
      const mockTranslator = {
        translate: jest.fn().mockResolvedValue('Hola mundo fallback')
      };
      const getTranslatorSpy = jest.spyOn(translationService, 'getTranslator').mockReturnValue(mockTranslator);

      // Setup: ensure console.warn doesn't pollute test output, but we can verify it
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

      // Call the service
      const result = await translationService.translate('Hello world', 'en', 'es');

      // Verify: translateWithCache was called
      expect(translateWithCache).toHaveBeenCalledWith('Hello world', 'es', 'en');

      // Verify: console.warn was called with the error message
      expect(warnSpy).toHaveBeenCalledWith(
        '[TranslationService] Cache layer failed, using raw translator:',
        mockError.message
      );

      // Verify: getTranslator was called
      expect(getTranslatorSpy).toHaveBeenCalled();

      // Verify: fallback raw translator was called
      expect(mockTranslator.translate).toHaveBeenCalledWith('Hello world', 'en', 'es');

      // Verify: the result is the expected fallback result
      expect(result).toBe('Hola mundo fallback');

      warnSpy.mockRestore();
    });

    it('should return cached translation when cache layer succeeds', async () => {
       // Setup: Mock translateWithCache to return successfully
       translateWithCache.mockResolvedValueOnce({ translatedText: 'Hola mundo' });
       const getTranslatorSpy = jest.spyOn(translationService, 'getTranslator');

       // Call the service
       const result = await translationService.translate('Hello world', 'en', 'es');

       // Verify: translateWithCache was called
       expect(translateWithCache).toHaveBeenCalledWith('Hello world', 'es', 'en');

       // Verify: getTranslator was NOT called
       expect(getTranslatorSpy).not.toHaveBeenCalled();

       // Verify: result comes from the cache
       expect(result).toBe('Hola mundo');
    });

    it('should return original text when source and target languages are the same', async () => {
       const getTranslatorSpy = jest.spyOn(translationService, 'getTranslator');

       // Call the service
       const result = await translationService.translate('Hello world', 'en', 'en');

       // Verify: translateWithCache was NOT called
       expect(translateWithCache).not.toHaveBeenCalled();

       // Verify: getTranslator was NOT called
       expect(getTranslatorSpy).not.toHaveBeenCalled();

       // Verify: result is original text
       expect(result).toBe('Hello world');
    });
  });
});