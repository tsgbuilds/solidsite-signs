// Pipe the password on stdin; do not put it in command-line arguments or shell history.
import { passwordHash } from '../lib/admin.mjs';
let password = '';
for await (const chunk of process.stdin) {
  password += chunk;
  if (password.length > 258) throw new Error('Password exceeds 256 characters.');
}
password = password.replace(/\r?\n$/, '');
if (!password || password.length > 256) throw new Error('A password between 1 and 256 characters is required.');
process.stdout.write(await passwordHash(password) + '\n');
