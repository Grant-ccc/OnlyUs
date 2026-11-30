import { createHash, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
export function privateIpv4(host: string): boolean {
  if (isIP(host) !== 4) return false;
  const [a, b] = host.split('.').map(Number);
  return a === 10 || (a === 172 && b! >= 16 && b! <= 31) || (a === 192 && b === 168);
}
// Tailscale's documented CGNAT pool; no arbitrary public IPv4 or hostname is accepted.
export function tailscaleIpv4(host: string): boolean {
  if (isIP(host) !== 4) return false;
  const [a, b] = host.split('.').map(Number);
  return a === 100 && b! >= 64 && b! <= 127;
}
export function deviceIpv4(host: string): boolean {
  return privateIpv4(host) || tailscaleIpv4(host);
}
export function validDeviceToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}
export function authorized(header: string | undefined, token: string): boolean {
  if (!header?.startsWith('Bearer ')) return false;
  return timingSafeEqual(
    createHash('sha256').update(header.slice(7)).digest(),
    createHash('sha256').update(token).digest(),
  );
}
