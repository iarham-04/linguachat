import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import CryptoJS from 'crypto-js';
import { decryptMessage } from './crypto.js';

describe('decryptMessage', () => {
  const mockRoomCode = 'secret-room';
  const plainText = 'Hello World';
  let validCiphertext;

  beforeEach(() => {
    // Generate a valid ciphertext for the happy path test
    validCiphertext = CryptoJS.AES.encrypt(plainText, mockRoomCode).toString();
    // Spy on console.error to keep test output clean and allow asserting
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('successfully decrypts a valid ciphertext with the correct roomCode', () => {
    const result = decryptMessage(validCiphertext, mockRoomCode);
    expect(result).toBe(plainText);
  });

  it('returns an empty string if ciphertext is missing', () => {
    expect(decryptMessage('', mockRoomCode)).toBe('');
    expect(decryptMessage(null, mockRoomCode)).toBe('');
    expect(decryptMessage(undefined, mockRoomCode)).toBe('');
  });

  it('returns the raw ciphertext if roomCode is missing', () => {
    expect(decryptMessage(validCiphertext, '')).toBe(validCiphertext);
    expect(decryptMessage(validCiphertext, null)).toBe(validCiphertext);
  });

  it('returns raw ciphertext if decryption results in a falsy value (empty string)', () => {
    // Mock CryptoJS.AES.decrypt to return an object that results in an empty string when toString is called
    vi.spyOn(CryptoJS.AES, 'decrypt').mockReturnValue({
      toString: () => ''
    });

    const result = decryptMessage(validCiphertext, mockRoomCode);

    expect(result).toBe(validCiphertext);
    expect(CryptoJS.AES.decrypt).toHaveBeenCalledWith(validCiphertext, mockRoomCode);
  });

  it('catches an error, logs it, and returns raw ciphertext if an exception is thrown', () => {
    const mockError = new Error('Simulated decryption error');
    vi.spyOn(CryptoJS.AES, 'decrypt').mockImplementation(() => {
      throw mockError;
    });

    const result = decryptMessage(validCiphertext, mockRoomCode);

    expect(result).toBe(validCiphertext);
    expect(console.error).toHaveBeenCalledWith('Decryption error:', mockError);
  });
});
