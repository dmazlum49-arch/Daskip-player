// Device identity without login, same format as the DASKIP web app:
// MAC (locally administered, AA:BB:..) + 8-char key. Created once, never regenerated,
// because playlists on the server are bound to it.
import { File, Paths } from 'expo-file-system';

export type Device = { mac: string; key: string };

const HEX = '0123456789ABCDEF';
const KEY_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function random(chars: string, length: number) {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') crypto.getRandomValues(bytes);
  else for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

export function normalizeMac(raw: string): string {
  const hex = String(raw || '').toUpperCase().replace(/[^0-9A-F]/g, '');
  return hex.length === 12 ? hex.match(/.{2}/g)!.join(':') : '';
}

export function normalizeKey(raw: string): string {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function deviceFile() {
  return new File(Paths.document, 'daskip-device.json');
}

let cached: Device | null = null;

export async function getDevice(): Promise<Device> {
  if (cached) return cached;
  const f = deviceFile();
  try {
    if (f.exists) {
      const saved = JSON.parse(await f.text());
      if (saved?.mac && saved?.key) {
        cached = saved;
        return saved;
      }
    }
  } catch {}
  const hex = random(HEX, 12).split('');
  hex[1] = random('26AE', 1); // locally administered address, never collides with real hardware
  const device = { mac: normalizeMac(hex.join('')), key: random(KEY_CHARS, 8) };
  try {
    if (!f.exists) f.create();
    await f.write(JSON.stringify(device));
  } catch {}
  cached = device;
  return device;
}

/** Replace this app's identity, e.g. to take over an existing device (MAC + key) from another install. */
export async function setDevice(device: Device) {
  const f = deviceFile();
  if (!f.exists) f.create();
  await f.write(JSON.stringify(device));
  cached = device;
}
