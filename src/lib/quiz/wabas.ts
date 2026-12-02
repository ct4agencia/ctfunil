export const WABA_INSTANCE = /^[a-zA-Z0-9_-]{1,128}$/;

export function whatsappNumber(value: string): string | null {
  if (!/^[+\d().\s-]+$/.test(value)) return null;
  const digits = value.replace(/\D/g, "");
  return /^[1-9]\d{9,14}$/.test(digits) ? digits : null;
}

export function wabaLinkTemplate(destination: string): URL | null {
  try {
    const url = new URL(destination);
    if (url.origin !== "https://wa.me" || url.username || url.password) return null;
    return /^\/(?:\{waba\}|%7bwaba%7d)$/i.test(url.pathname) ? url : null;
  } catch {
    return null;
  }
}
