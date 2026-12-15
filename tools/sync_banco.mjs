// tools/sync_banco.mjs — Genera cases/CASE_*.json desde el banco clínico único (pataforista/banco-clinico).
// El banco guarda los casos compartidos con Gacha Hospital, ENARM Motor y Railshooter; este script corre su
// generador para Dr. Swipe. Después, dr-swipe/sync_cases.js copia cases/ a public/cases/ como siempre.
// Uso (desde la raíz del repositorio):
//   npm run banco:sync         reescribe cases/ desde el banco
//   npm run banco:verificar    falla si cases/ no coincide con el banco
// Ruta del banco: variable BANCO_CLINICO, o ../banco-clinico (clonado junto a este repositorio).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const banco = path.resolve(raiz, process.env.BANCO_CLINICO || '../banco-clinico');
const generador = path.join(banco, 'scripts/construir.mjs');

if (!fs.existsSync(generador)) {
  console.error(`No encuentro el banco clínico en ${banco}.`);
  console.error('Clona pataforista/banco-clinico junto a este repositorio o define BANCO_CLINICO=<ruta>.');
  process.exit(1);
}

const args = [generador, '--juego', 'swipe', '--destino', path.join(raiz, 'cases')];
if (process.argv.includes('--verificar')) args.push('--verificar');
const r = spawnSync(process.execPath, args, { stdio: 'inherit' });
process.exit(r.status ?? 1);
