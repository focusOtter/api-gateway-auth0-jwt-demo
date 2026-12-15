#!/usr/bin/env node
const token = process.argv[2] ?? process.env.TOKEN;
if (!token) {
  console.error('Usage: node scripts/decode-jwt.mjs <access-token>');
  process.exit(1);
}
const parts = token.split('.');
if (parts.length !== 3) {
  console.error('Expected a compact JWT with header, payload, and signature.');
  process.exit(1);
}
const decode = value => JSON.parse(Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
console.log(JSON.stringify({ header: decode(parts[0]), payload: decode(parts[1]) }, null, 2));
