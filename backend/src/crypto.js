import crypto from 'node:crypto';

// Chave derivada para criptografia AES-256-GCM da senha do usuário técnico B1i
const SECRET_KEY = crypto
  .createHash('sha256')
  .update(process.env.EPI_SECRET_KEY || 'epi-one-offshore-sap-b1-aes256-secret-key')
  .digest();

export function encryptPassword(plainText) {
  if (!plainText) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', SECRET_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptPassword(cipherText) {
  if (!cipherText || !cipherText.includes(':')) return '';
  try {
    const [ivHex, tagHex, dataHex] = cipherText.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(tagHex, 'hex');
    const encrypted = Buffer.from(dataHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', SECRET_KEY, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export function hashUserPassword(plainText) {
  return crypto
    .createHash('sha256')
    .update(`epi-one-offshore-user:${plainText}`)
    .digest('hex');
}

