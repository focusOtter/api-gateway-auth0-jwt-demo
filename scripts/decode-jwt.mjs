#!/usr/bin/env node
const readStdin = () => new Promise((resolve, reject) => {
  let body = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', chunk => { body += chunk; });
  process.stdin.on('end', () => resolve(body.trim()));
  process.stdin.on('error', reject);
});

const token = process.argv[2] ?? process.env.TOKEN ?? (process.stdin.isTTY ? '' : await readStdin());
if (!token) {
  console.error('Usage: printf "%s" "$TOKEN" | node scripts/decode-jwt.mjs');
  process.exit(1);
}
const parts = token.split('.');
if (parts.length !== 3) {
  console.error('Expected a compact JWT with header, payload, and signature.');
  process.exit(1);
}
const decode = value => JSON.parse(Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
console.log(JSON.stringify({ header: decode(parts[0]), payload: decode(parts[1]) }, null, 2));
