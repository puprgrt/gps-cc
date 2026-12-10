import test from 'node:test';
import assert from 'node:assert/strict';
import { extractActiveRequestOrigin } from './authOriginContext.ts';

test('extractActiveRequestOrigin prioritizes x-forwarded-host and x-forwarded-proto for reverse-proxied domains', () => {
  const headers = new Headers({
    host: '0.0.0.0:3000',
    'x-forwarded-host': 'gps-cc.garutkab.go.id',
    'x-forwarded-proto': 'https',
  });
  const origin = extractActiveRequestOrigin(headers, 'http://localhost:3000/api/auth/signout');
  assert.equal(origin, 'https://gps-cc.garutkab.go.id');
});

test('extractActiveRequestOrigin uses active LAN IP host header when accessed over local network', () => {
  const headers = new Headers({
    host: '192.168.1.50:3000',
    origin: 'http://192.168.1.50:3000',
  });
  const origin = extractActiveRequestOrigin(headers, 'http://localhost:3000/api/auth/callback/credentials');
  assert.equal(origin, 'http://192.168.1.50:3000');
});

test('extractActiveRequestOrigin rejects 0.0.0.0 bind host and falls back to origin/referer header', () => {
  const headers = new Headers({
    host: '0.0.0.0:3000',
    origin: 'https://pupr-garut.example.id',
  });
  const origin = extractActiveRequestOrigin(headers, 'http://0.0.0.0:3000/api/auth/signin');
  assert.equal(origin, 'https://pupr-garut.example.id');
});
