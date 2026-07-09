const { translateWithCache, getCacheStats } = require('../src/lib/translateWithCache');
const redis = require('../src/lib/redis');
const mockTranslator = require('../src/services/mockTranslator');
const crypto = require('crypto');

jest.mock('../src/lib/redis', () => ({
  get: jest.fn(),
  set: jest.fn(),
}));

jest.mock('../src/services/mockTranslator', () => ({
  translate: jest.fn(),
}));

describe('translateWithCache', () => {
  const originalConsoleLog = console.log;
  const originalConsoleWarn = console.warn;
  let initialStats;

  beforeAll(() => {
    // Suppress console output during tests
    console.log = jest.fn();
    console.warn = jest.fn();
  });

  afterAll(() => {
    console.log = originalConsoleLog;
    console.warn = originalConsoleWarn;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    initialStats = getCacheStats();
  });

  it('should return cached translation on a cache hit', async () => {
    redis.get.mockResolvedValueOnce('Hola');

    const result = await translateWithCache('Hello', 'es', 'en');

    expect(redis.get).toHaveBeenCalledTimes(1);
    expect(mockTranslator.translate).not.toHaveBeenCalled();
    expect(redis.set).not.toHaveBeenCalled();

    expect(result).toEqual({
      translatedText: 'Hola',
      fromCache: true,
      cacheKey: expect.any(String),
    });

    const newStats = getCacheStats();
    expect(newStats.hits).toBe(initialStats.hits + 1);
  });

  it('should call translation API and set cache on a cache miss', async () => {
    redis.get.mockResolvedValueOnce(null);
    mockTranslator.translate.mockResolvedValueOnce('Bonjour');
    redis.set.mockResolvedValueOnce('OK');

    const result = await translateWithCache('Hello', 'fr', 'en');

    expect(redis.get).toHaveBeenCalledTimes(1);
    expect(mockTranslator.translate).toHaveBeenCalledWith('Hello', 'en', 'fr');
    expect(redis.set).toHaveBeenCalledTimes(1);

    expect(result).toEqual({
      translatedText: 'Bonjour',
      fromCache: false,
      cacheKey: expect.any(String),
    });

    const newStats = getCacheStats();
    expect(newStats.misses).toBe(initialStats.misses + 1);
  });

  it('should fallback to translation API if redis.get throws an error', async () => {
    redis.get.mockRejectedValueOnce(new Error('Redis connection failed'));
    mockTranslator.translate.mockResolvedValueOnce('Ciao');
    redis.set.mockResolvedValueOnce('OK');

    const result = await translateWithCache('Hello', 'it', 'en');

    expect(redis.get).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledWith(
      'Redis get failed, skipping cache:',
      'Redis connection failed'
    );
    expect(mockTranslator.translate).toHaveBeenCalledWith('Hello', 'en', 'it');
    expect(redis.set).toHaveBeenCalledTimes(1);

    expect(result).toEqual({
      translatedText: 'Ciao',
      fromCache: false,
      cacheKey: expect.any(String),
    });
  });

  it('should return translated text even if redis.set throws an error', async () => {
    redis.get.mockResolvedValueOnce(null);
    mockTranslator.translate.mockResolvedValueOnce('Guten Tag');
    redis.set.mockRejectedValueOnce(new Error('Redis write failed'));

    const result = await translateWithCache('Good Day', 'de', 'en');

    expect(redis.get).toHaveBeenCalledTimes(1);
    expect(mockTranslator.translate).toHaveBeenCalledWith('Good Day', 'en', 'de');
    expect(redis.set).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalledWith(
      'Redis set failed:',
      'Redis write failed'
    );

    expect(result).toEqual({
      translatedText: 'Guten Tag',
      fromCache: false,
      cacheKey: expect.any(String),
    });
  });
});
