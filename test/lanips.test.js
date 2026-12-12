/* lanips.test.js — factory-LAN address must rank first among adapters. */
'use strict';
const assert = require('assert');
const { rankLanIps } = require('../src/lanips');

function v4(address) { return { family: 'IPv4', address, internal: false }; }

// Typical server PC: Tailscale + VirtualBox + Wi-Fi LAN + loopback.
let ips = rankLanIps({
  'Tailscale': [v4('100.101.20.5')],
  'VirtualBox Host-Only Network': [v4('192.168.56.1')],
  'Wi-Fi': [v4('192.168.1.50')],
  'Loopback Pseudo-Interface 1': [{ family: 'IPv4', address: '127.0.0.1', internal: true }]
});
assert.strictEqual(ips[0], '192.168.1.50', 'LAN Wi-Fi first, got ' + ips.join(','));
assert.strictEqual(ips.length, 3, 'loopback excluded');

// Ethernet 10.x vs Hyper-V 172.x vs link-local.
ips = rankLanIps({
  'vEthernet (WSL)': [v4('172.20.16.1')],
  'Ethernet': [v4('10.0.0.23')],
  'Ethernet 2': [v4('169.254.9.9')]
});
assert.strictEqual(ips[0], '10.0.0.23', 'ethernet 10.x first, got ' + ips.join(','));
assert.strictEqual(ips[ips.length - 1], '169.254.9.9', 'link-local last');

// Single LAN address only.
ips = rankLanIps({ 'Ethernet': [v4('192.168.0.10')] });
assert.deepStrictEqual(ips, ['192.168.0.10']);

// IPv6-only / empty input.
assert.deepStrictEqual(rankLanIps({}), []);
assert.deepStrictEqual(rankLanIps({ 'Wi-Fi': [{ family: 'IPv6', address: 'fe80::1', internal: false }] }), []);

console.log('lanips.test.js PASSED — LAN address ranks first over Tailscale/virtual adapters.');
