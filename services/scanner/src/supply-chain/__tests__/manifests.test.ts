import { describe, it, expect } from "vitest";
import { mkdtemp, mkdir, writeFile, symlink, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  parsePackageLock,
  parseRequirementsTxt,
  PathTraversalError,
  ManifestParseError,
} from "../manifests.js";

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures");

describe("parsePackageLock", () => {
  it("parses a v3 lockfile", async () => {
    const deps = await parsePackageLock(fixtures, "package-lock.v3.json");
    const byName = Object.fromEntries(deps.map((d) => [d.name, d]));
    expect(byName["lodash"]?.version).toBe("4.17.21");
    expect(byName["lodash"]?.direct).toBe(true);
    expect(byName["express"]?.version).toBe("4.18.2");
  });

  it("extracts scoped nested packages and ignores workspace entries", async () => {
    const deps = await parsePackageLock(fixtures, "package-lock.v3.json");
    const names = deps.map((d) => d.name);
    expect(names).toContain("@scope/pkg");
    expect(names).not.toContain("packages/app");
    expect(deps.find((d) => d.name === "@scope/pkg")?.direct).toBe(false);
  });

  it("parses a v2 lockfile", async () => {
    const deps = await parsePackageLock(fixtures, "package-lock.v2.json");
    expect(deps.map((d) => d.name).sort()).toEqual(["express", "lodash"]);
  });

  it("returns [] when the file does not exist", async () => {
    expect(await parsePackageLock(fixtures, "nope.json")).toEqual([]);
  });

  it("throws ManifestParseError on malformed JSON", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "ra-"));
    try {
      await writeFile(path.join(dir, "package-lock.json"), "{ not valid json");
      await expect(parsePackageLock(dir)).rejects.toBeInstanceOf(ManifestParseError);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("throws ManifestParseError on an empty file", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "ra-"));
    try {
      await writeFile(path.join(dir, "package-lock.json"), "");
      await expect(parsePackageLock(dir)).rejects.toBeInstanceOf(ManifestParseError);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("throws ManifestParseError when packages is not an object", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "ra-"));
    try {
      await writeFile(path.join(dir, "package-lock.json"), '{ "packages": 5 }');
      await expect(parsePackageLock(dir)).rejects.toBeInstanceOf(ManifestParseError);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("parseRequirementsTxt", () => {
  it("extracts only exact pins, lowercases names, ignores comments", async () => {
    const deps = await parseRequirementsTxt(fixtures, "requirements.txt");
    const pairs = deps.map((d) => `${d.name}@${d.version}`).sort();
    expect(pairs).toEqual(["django@4.2.7", "flask@3.0.0", "requests@2.31.0"]);
  });

  it("returns [] when the file does not exist", async () => {
    expect(await parseRequirementsTxt(fixtures, "missing.txt")).toEqual([]);
  });
});

describe("path traversal protection", () => {
  it("rejects ../../etc/passwd", async () => {
    await expect(parsePackageLock(fixtures, "../../etc/passwd")).rejects.toBeInstanceOf(PathTraversalError);
    await expect(parseRequirementsTxt(fixtures, "../../etc/passwd")).rejects.toBeInstanceOf(PathTraversalError);
  });

  it("rejects absolute paths outside the root", async () => {
    const outside = path.resolve("/etc/passwd");
    await expect(parseRequirementsTxt(fixtures, outside)).rejects.toBeInstanceOf(PathTraversalError);
  });

  it("rejects null bytes", async () => {
    await expect(parseRequirementsTxt(fixtures, "requirements.txt\0.png")).rejects.toBeInstanceOf(PathTraversalError);
  });

  it("rejects a symlink pointing outside the root", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "ra-root-"));
    const outside = await mkdtemp(path.join(tmpdir(), "ra-out-"));
    try {
      await mkdir(outside, { recursive: true });
      await writeFile(path.join(outside, "secret.txt"), "requests==1.0.0");
      try {
        await symlink(path.join(outside, "secret.txt"), path.join(root, "requirements.txt"));
      } catch {
        console.warn("Symlink creation not permitted here (Windows?): test skipped");
        return;
      }
      await expect(parseRequirementsTxt(root)).rejects.toBeInstanceOf(PathTraversalError);
    } finally {
      await rm(root, { recursive: true, force: true });
      await rm(outside, { recursive: true, force: true });
    }
  });
});