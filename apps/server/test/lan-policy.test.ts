import { test } from 'node:test';
import assert from 'node:assert/strict';
import { privateIpv4, tailscaleIpv4, deviceIpv4 } from '../src/lan-policy.js';
test('phone addresses allow private LAN and only the Tailscale CGNAT IPv4 pool', () => {
  for (const host of ['10.0.0.1', '10.126.231.1', '172.16.0.1', '172.31.255.255', '192.168.0.1']) {
    assert(privateIpv4(host));
    assert(deviceIpv4(host));
  }
  for (const host of ['100.64.0.0', '100.64.0.1', '100.100.1.2', '100.127.255.255']) {
    assert(tailscaleIpv4(host));
    assert(deviceIpv4(host));
    assert.equal(privateIpv4(host), false);
  }
  for (const host of [
    '100.63.255.255',
    '100.128.0.0',
    '100.064.0.1',
    '100.64.0.256',
    '100.64.0.1.evil',
    '127.0.0.1',
    '0.0.0.0',
    '8.8.8.8',
    '169.254.1.1',
    '172.32.0.1',
    '::1',
    'fd7a:115c:a1e0::1',
    'example.com',
  ]) {
    assert.equal(deviceIpv4(host), false, host);
  }
});
