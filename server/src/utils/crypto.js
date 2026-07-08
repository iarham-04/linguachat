const CryptoJS = require('crypto-js');

/**
 * Encrypts a text message using the roomCode as the secret key.
 * @param {string} text - Plain text message
 * @param {string} roomCode - Room code (acting as key)
 * @returns {string} - Base64 encoded ciphertext
 */
function encryptMessage(text, secretKey) {
  if (!text) return '';
  if (!secretKey) return text;
  try {
    return CryptoJS.AES.encrypt(text, secretKey).toString();
  } catch (error) {
    console.error('Server encryption error:', error);
    return text;
  }
}

/**
 * Decrypts a ciphertext using the roomCode as the secret key.
 * @param {string} ciphertext - Encrypted message string
 * @param {string} roomCode - Room code (acting as key)
 * @returns {string} - Original plain text message
 */
function decryptMessage(ciphertext, secretKey) {
  if (!ciphertext) return '';
  if (!secretKey) return ciphertext;
  try {
    const bytes = CryptoJS.AES.decrypt(ciphertext, secretKey);
    const decrypted = bytes.toString(CryptoJS.enc.Utf8);
    if (!decrypted) {
      return ciphertext; // Fallback to raw ciphertext
    }
    return decrypted;
  } catch (error) {
    console.error('Server decryption error:', error);
    return ciphertext; // Fallback to raw ciphertext
  }
}

module.exports = {
  encryptMessage,
  decryptMessage,
};
