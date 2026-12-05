import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { privatePath } from "../scripts/check-private-files.mjs";

test("private files are rejected regardless of directory or case", () => {
  for (const path of [
    ".env.local", "outro/.clasprc.json", ".clasp.json", "sub/credentials.json",
    "sub/client_secret_test.json", "backup.db-wal", "data/qualquer.txt",
    "BI.PDF", "efetivo.csv", "backups/copia.json", "token.json",
  ]) assert.equal(privatePath(path), true, path);
});

test("synthetic PDF and normal project files remain permitted", () => {
  for (const path of ["tests/efetivo-sintetico.pdf", ".clasp.json.example", "package.json", "passagem/exemplos/fixture.json"]) {
    assert.equal(privatePath(path), false, path);
  }
});

test("staged private files block the check without disclosing their names", () => {
  const directory = mkdtempSync(join(tmpdir(), "escala-git-check-"));
  try {
    execFileSync("git", ["init", "--quiet"], { cwd: directory });
    writeFileSync(join(directory, "private.pdf"), "synthetic");
    execFileSync("git", ["add", "private.pdf"], { cwd: directory });
    const script = fileURLToPath(new URL("../scripts/check-private-files.mjs", import.meta.url));
    const result = spawnSync(process.execPath, [script, "--staged"], { cwd: directory, encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /1 arquivo/);
    assert.doesNotMatch(result.stderr, /private\.pdf/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("staged credential patterns are blocked without printing their contents", () => {
  const directory = mkdtempSync(join(tmpdir(), "escala-git-secret-"));
  try {
    execFileSync("git", ["init", "--quiet"], { cwd: directory });
    const syntheticCredential = ["gh", "p_", "A".repeat(36)].join("");
    writeFileSync(join(directory, "document.txt"), syntheticCredential);
    execFileSync("git", ["add", "document.txt"], { cwd: directory });
    const script = fileURLToPath(new URL("../scripts/check-private-files.mjs", import.meta.url));
    const result = spawnSync(process.execPath, [script, "--staged"], { cwd: directory, encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /padrão de credencial/);
    assert.doesNotMatch(result.stderr, /document\.txt/);
    assert.equal(result.stderr.includes(syntheticCredential), false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
