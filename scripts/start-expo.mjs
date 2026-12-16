#!/usr/bin/env node
/**
 * `npm start`: runs `expo start` on the Mac's Wi-Fi address written through nip.io
 * (exp://192-168-0-5.nip.io:8081 instead of exp://192.168.0.5:8081).
 *
 * Why: Google sign-in in Expo Go redirects back to exp://<host>:8081/--/auth/callback, and
 * Supabase refuses a bare IP there, sending the browser to the Site URL instead (the Google
 * screen then just keeps loading). The nip.io name points at the same IP and Supabase accepts
 * it with exp://** in Redirect URLs. The QR code Expo prints already uses this address.
 *
 * Set REACT_NATIVE_PACKAGER_HOSTNAME yourself to override, or run `npx expo start` for the plain IP.
 * Extra arguments are passed on, e.g. `npm start -- --clear`.
 */
import { networkInterfaces } from "node:os";
import { spawn } from "node:child_process";

function lanIPv4() {
  const nets = networkInterfaces();
  // Prefer Wi-Fi/Ethernet (en*, eth*, wlan*) over VPNs and virtual adapters.
  const names = Object.keys(nets).sort((a, b) => Number(!/^(en|eth|wlan)/.test(a)) - Number(!/^(en|eth|wlan)/.test(b)));
  for (const name of names) {
    for (const n of nets[name] ?? []) {
      if (n.family === "IPv4" && !n.internal && !n.address.startsWith("169.254.")) return n.address;
    }
  }
  return null;
}

const env = { ...process.env };
if (!env.REACT_NATIVE_PACKAGER_HOSTNAME) {
  const ip = lanIPv4();
  if (ip) env.REACT_NATIVE_PACKAGER_HOSTNAME = `${ip.replace(/\./g, "-")}.nip.io`;
}
if (env.REACT_NATIVE_PACKAGER_HOSTNAME) {
  console.log(`\nExpo Go address: exp://${env.REACT_NATIVE_PACKAGER_HOSTNAME}:8081 (Google sign-in works on this one)\n`);
}

const child = spawn("npx", ["expo", "start", ...process.argv.slice(2)], { stdio: "inherit", env, shell: process.platform === "win32" });
child.on("exit", (code) => process.exit(code ?? 0));
