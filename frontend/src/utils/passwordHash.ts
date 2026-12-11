export async function hashUserPasswordClient(plainText: string): Promise<string> {
  const data = new TextEncoder().encode(`epi-one-offshore-user:${plainText}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
