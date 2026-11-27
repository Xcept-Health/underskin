// Compress GLB files (quantization + meshopt): roughly 5x smaller.
import { execSync } from 'node:child_process';
import { readdirSync, renameSync } from 'node:fs';
for (const f of readdirSync('public/models').filter(f => f.endsWith('.glb') && !f.includes('.raw'))) {
  const p = `public/models/${f}`, raw = p.replace('.glb', '.raw.glb');
  renameSync(p, raw);
  execSync(`npx gltf-transform meshopt "${raw}" "${p}" --level medium`, { stdio: 'inherit' });
  execSync(`rm "${raw}"`);
}
