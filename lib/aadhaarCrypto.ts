import * as Crypto from 'expo-crypto';
import CryptoJS from 'crypto-js';

export async function encryptAadhaarDigits(plainDigits: string, keyHex: string): Promise<string> {
  const ivBytes = await Crypto.getRandomBytesAsync(16);
  const ivHex = Array.from(ivBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const iv = CryptoJS.enc.Hex.parse(ivHex);
  const key = CryptoJS.enc.Hex.parse(keyHex);
  const encrypted = CryptoJS.AES.encrypt(plainDigits, key, { iv, mode: CryptoJS.mode.CBC });
  return ivHex + ':' + encrypted.ciphertext.toString(CryptoJS.enc.Hex);
}

export function decryptAadhaarDigits(ciphertext: string, keyHex: string): string {
  const [ivHex, dataHex] = ciphertext.split(':');
  if (!ivHex || !dataHex) {
    const bytes = CryptoJS.AES.decrypt(ciphertext, keyHex);
    return bytes.toString(CryptoJS.enc.Utf8);
  }
  const iv = CryptoJS.enc.Hex.parse(ivHex);
  const key = CryptoJS.enc.Hex.parse(keyHex);
  const cipherParams = CryptoJS.lib.CipherParams.create({
    ciphertext: CryptoJS.enc.Hex.parse(dataHex),
  });
  const decrypted = CryptoJS.AES.decrypt(cipherParams, key, { iv, mode: CryptoJS.mode.CBC });
  return decrypted.toString(CryptoJS.enc.Utf8);
}

export function formatAadhaarMasked(digits: string): string {
  const d = digits.replace(/\D/g, '').slice(0, 12);
  if (d.length <= 4) return d.padStart(4, '•').replace(/•/g, '•');
  const last = d.slice(-4);
  const hidden = 'XXXX XXXX ';
  return hidden + last;
}

export function aadhaarLastFour(digits: string): string {
  const d = digits.replace(/\D/g, '');
  return d.slice(-4).padStart(4, '0');
}
