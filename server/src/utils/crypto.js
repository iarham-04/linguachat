const CryptoJS = require('crypto-js');

/**
 * Encrypts a text message using the roomCode as the secret key.
 * @param {string} text - Plain text message
 * @param {string} roomCode - Room code (acting as key)
 * @returns {string} - Base64 encoded ciphertext
 */
function encryptMessage(text, roomCode) {
  if (!text) return '';
  if (!roomCode) return text;
  try {
    return CryptoJS.AES.encrypt(text, roomCode).toString();
  } catch (error) {
    console.error('Server encryption error:', error);
    throw new Error('Encryption failed'); // Do not leak plaintext
  }
}

/**
 * Decrypts a ciphertext using the roomCode as the secret key.
 * @param {string} ciphertext - Encrypted message string
 * @param {string} roomCode - Room code (acting as key)
 * @returns {string} - Original plain text message
 */
function decryptMessage(ciphertext, roomCode) {
  if (!ciphertext) return '';
  if (!roomCode) return ciphertext;
  try {
    const bytes = CryptoJS.AES.decrypt(ciphertext, roomCode);
    const decrypted = bytes.toString(CryptoJS.enc.Utf8);
    if (!decrypted) {
      throw new Error('Decryption resulted in empty string'); // Do not fallback to raw ciphertext
    }
    return decrypted;
  } catch (error) {
    console.error('Server decryption error:', error);
    throw new Error('Decryption failed'); // Do not fallback to raw ciphertext
  }
}

module.exports = {
  encryptMessage,
  decryptMessage,
};
