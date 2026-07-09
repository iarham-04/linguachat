const { test, describe } = require('node:test');
const assert = require('node:assert');
const { encryptMessage, decryptMessage } = require('../src/utils/crypto');

describe('crypto utils', () => {
  const roomCode = 'secret-room-123';
  const message = 'Hello, this is a secret message!';

  test('encryptMessage and decryptMessage happy path', () => {
    const encrypted = encryptMessage(message, roomCode);
    assert.notStrictEqual(encrypted, message, 'Encrypted message should not match plain text');
    assert.strictEqual(typeof encrypted, 'string', 'Encrypted message should be a string');
    assert.ok(encrypted.length > 0, 'Encrypted message should not be empty');

    const decrypted = decryptMessage(encrypted, roomCode);
    assert.strictEqual(decrypted, message, 'Decrypted message should match original plain text');
  });

  test('encryptMessage with empty text', () => {
    const result = encryptMessage('', roomCode);
    assert.strictEqual(result, '', 'Should return empty string when text is empty');
  });

  test('encryptMessage with missing room code', () => {
    const result = encryptMessage(message, '');
    assert.strictEqual(result, message, 'Should return original text when room code is missing');
  });

  test('decryptMessage with empty text', () => {
    const result = decryptMessage('', roomCode);
    assert.strictEqual(result, '', 'Should return empty string when ciphertext is empty');
  });

  test('decryptMessage with missing room code', () => {
    const encrypted = encryptMessage(message, 'temp-key');
    const result = decryptMessage(encrypted, '');
    assert.strictEqual(result, encrypted, 'Should return ciphertext when room code is missing');
  });

  test('decryptMessage with malformed ciphertext', () => {
    const malformed = 'not-a-valid-ciphertext';

    // Suppress console.error for this test to keep output clean
    const originalConsoleError = console.error;
    console.error = () => {};

    const result = decryptMessage(malformed, roomCode);

    // Restore console.error
    console.error = originalConsoleError;

    assert.strictEqual(result, malformed, 'Should return original ciphertext when decryption fails due to malformed input');
  });

  test('decryptMessage with invalid decryption key', () => {
    const encrypted = encryptMessage(message, roomCode);

    // Suppress console.error for this test to keep output clean
    const originalConsoleError = console.error;
    console.error = () => {};

    const result = decryptMessage(encrypted, 'wrong-key');

    // Restore console.error
    console.error = originalConsoleError;

    assert.strictEqual(result, encrypted, 'Should return original ciphertext when decryption fails due to wrong key');
  });
});
