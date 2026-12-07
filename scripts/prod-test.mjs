// Copie de test en version de production (http://localhost:3002), pour vérifier ce qui
// n'existe qu'en production (pré-chargement des pages, rapidité réelle). Mêmes réglages que
// dev-test.mjs : base de .env.test.local, APPLI_TEST=1 (ni mails, ni notifications, ni Drive).
// (Le build local n'a aucun effet sur le site en ligne : Vercel construit le sien.)
import { spawnSync, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

if (!existsSync(".env.test.local")) {
  console.error("Fichier .env.test.local absent : voir la procédure dans scripts/preparer-copie-test.mts.");
  process.exit(1);
}
const env = { ...process.env, APPLI_TEST: "1" };
for (const ligne of readFileSync(".env.test.local", "utf8").split(/\r?\n/)) {
  const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(ligne);
  if (m) env[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
}
const build = spawnSync("npx", ["next", "build"], { env, stdio: "inherit", shell: true });
if (build.status !== 0) process.exit(build.status ?? 1);
const enfant = spawn("npx", ["next", "start", "-p", "3002"], { env, stdio: "inherit", shell: true });
enfant.on("exit", (code) => process.exit(code ?? 0));
