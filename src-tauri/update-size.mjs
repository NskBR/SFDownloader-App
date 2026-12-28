import { statSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [binary, output] = process.argv.slice(2);
const root = fileURLToPath(new URL('./resources/media-tools/', import.meta.url));
let bytes = statSync(binary).size;
for (const path of readdirSync(root, { recursive: true })) {
  const file = statSync(join(root, path));
  if (file.isFile()) bytes += file.size;
}
writeFileSync(output, String(bytes));
