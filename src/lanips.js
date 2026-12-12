/* Rank this PC's IPv4 addresses so the factory-LAN address comes first.
   A server PC often has several addresses (Tailscale 100.x, VirtualBox
   192.168.56.x, Hyper-V/WSL 172.x); factory PCs must use the real LAN one.
   Pure function over os.networkInterfaces() output — unit-tested. */
'use strict';

function ipScore(name, addr) {
  var n = String(name || '').toLowerCase();
  var parts = String(addr).split('.').map(Number);
  var a = parts[0], b = parts[1];
  var score = 0;
  // Real LAN ranges first.
  if (a === 192 && b === 168) score += 40;
  else if (a === 10) score += 35;
  else if (a === 172 && b >= 16 && b <= 31) score += 25;
  // Tailscale / CGNAT 100.64.0.0/10 — for home access, not factory PCs.
  if (a === 100 && b >= 64 && b <= 127) score -= 40;
  // Link-local — almost never the right address.
  if (a === 169 && b === 254) score -= 60;
  // Virtual / tunnel adapters by interface name.
  if (/tailscale|virtualbox|vmware|hyper-v|vethernet|docker|wsl|loopback|virtual/.test(n)) score -= 50;
  if (/wi-?fi|ethernet|eth|en0|wlan/.test(n)) score += 10;
  return score;
}

function rankLanIps(ifaces) {
  var found = [];
  Object.keys(ifaces || {}).forEach(function (name) {
    (ifaces[name] || []).forEach(function (a) {
      if (a.family === 'IPv4' && !a.internal) {
        found.push({ ip: a.address, score: ipScore(name, a.address) });
      }
    });
  });
  found.sort(function (x, y) { return y.score - x.score; });
  return found.map(function (f) { return f.ip; });
}

module.exports = { rankLanIps: rankLanIps, ipScore: ipScore };
