import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const rootDir = process.cwd();
const apiDir = path.join(rootDir, "src", "app", "api");
const public404 = path.join(rootDir, "public", "404.html");
const backupApiDir = path.join(rootDir, ".local", "tmp-api-routes-backup");
const backup404 = path.join(rootDir, ".local", "tmp-404-backup.html");
const outDir = path.join(rootDir, "out");

const cleanupTargets = [
  "index.html",
  "index.txt",
  "404",
  "404.html",
  "_next",
  "_not-found",
  "room",
  "__next.__PAGE__.txt",
  "__next._full.txt",
  "__next._head.txt",
  "__next._index.txt",
  "__next._tree.txt",
];

fs.mkdirSync(path.dirname(backupApiDir), { recursive: true });
fs.rmSync(backupApiDir, { recursive: true, force: true });
fs.rmSync(backup404, { force: true });

let movedApi = false;
let moved404 = false;

try {
  if (fs.existsSync(apiDir)) {
    fs.renameSync(apiDir, backupApiDir);
    movedApi = true;
  }
  if (fs.existsSync(public404)) {
    fs.renameSync(public404, backup404);
    moved404 = true;
  }

  fs.rmSync(path.join(rootDir, ".next"), { recursive: true, force: true });
  fs.rmSync(outDir, { recursive: true, force: true });

  execSync("npx next build --webpack", {
    cwd: rootDir,
    stdio: "inherit",
    env: {
      ...process.env,
      GITHUB_PAGES: "true",
    },
  });

  for (const name of cleanupTargets) {
    fs.rmSync(path.join(rootDir, name), { recursive: true, force: true });
  }

  for (const entry of fs.readdirSync(outDir)) {
    fs.cpSync(path.join(outDir, entry), path.join(rootDir, entry), {
      recursive: true,
    });
  }

  fs.writeFileSync(path.join(rootDir, ".nojekyll"), "");
  fs.rmSync(outDir, { recursive: true, force: true });

  console.log("Successfully exported GitHub Pages static site to repository root.");
} finally {
  if (movedApi && fs.existsSync(backupApiDir)) {
    fs.renameSync(backupApiDir, apiDir);
  }
  if (moved404 && fs.existsSync(backup404)) {
    fs.renameSync(backup404, public404);
  }
}
