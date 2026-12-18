import assert from "node:assert/strict";
import { mkdtemp, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { findDownload } from "../src/api/downloadLookup.ts";

test("matches the downloaded copy by content and detects moves", async () => {
  const dir = await mkdtemp(join(tmpdir(), "snapi-download-"));
  const source = join(dir, "source");
  const name = "Мой файл.tar.gz";
  const copy = join(dir, "Мой файл.tar (1).gz");
  await writeFile(source, "abc");
  await writeFile(join(dir, name), "xyz");
  await writeFile(copy, "abc");
  assert.equal(await findDownload(dir, name, source, 3), copy);
  await writeFile(copy, "xyz");
  assert.equal(await findDownload(dir, name, source, 3), undefined);
  await writeFile(copy, "abc");
  assert.equal(await findDownload(dir, name, source, 3), copy);
  await rename(copy, join(dir, "moved"));
  assert.equal(await findDownload(dir, name, source, 3), undefined);
  assert.equal(await findDownload(dir, "moved", source, 3), join(dir, "moved"));
  assert.equal(await findDownload(dir, "../source", source, 3), undefined);
});
