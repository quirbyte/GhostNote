const toBase64 = (buf: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(buf)));

export async function encryptMsg(msg: string) {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(msg)
  );
  const rawKey = await crypto.subtle.exportKey("raw", key);

  return {
    ciphertext: toBase64(encrypted),
    iv: toBase64(iv),
    key: toBase64(rawKey).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", ""),
  };
}

const fromBase64 = (b64: string) => {
  const normalized = b64.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
};

export async function decryptMsg(
  ciphertext: string,
  iv: string,
  key: string
): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    fromBase64(key),
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );

  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(iv) },
    cryptoKey,
    fromBase64(ciphertext)
  );

  return new TextDecoder().decode(decrypted);
}

export function formatTtl(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  const parts: string[] = [];
  if (hrs > 0) parts.push(`${hrs} ${hrs === 1 ? "hour" : "hours"}`);
  if (mins > 0) parts.push(`${mins} ${mins === 1 ? "minute" : "minutes"}`);
  if (secs > 0 || parts.length === 0) {
    parts.push(`${secs} ${secs === 1 ? "second" : "seconds"}`);
  }

  return parts.join(" ");
}