import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import type { Ecosystem } from "@repoaudit/shared-types";

/**
 * STATIC manifest / lockfile parsing.
 *
 * SECURITY: Never run npm install, pip install, setup.py, or any
 * package-manager resolution on an untrusted repository.
 * Only read manifest files as data.
 */
export interface DeclaredDependency {
  ecosystem: Ecosystem;
  name: string;
  version: string;
  manifestPath: string;
  direct?: boolean;
}

/** Thrown when a path tries to leave the scan root. */
export class PathTraversalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PathTraversalError";
  }
}

/** Thrown when a manifest file is malformed. */
export class ManifestParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ManifestParseError";
  }
}

type LockPackage = {
  version?: string;
  dev?: boolean;
  link?: boolean;
};

type LockRoot = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
};

/** npm lockfile v2/v3 (`packages` map). */
export async function parsePackageLock(
  workspaceDir: string,
  relPath = "package-lock.json"
): Promise<DeclaredDependency[]> {
  const raw = await readOptional(workspaceDir, relPath);

  if (raw === undefined) return [];

  let lock: { packages?: Record<string, LockPackage> };

  try {
    lock = JSON.parse(raw);
  } catch {
    throw new ManifestParseError(`Invalid JSON in ${relPath}`);
  }

  if (
    typeof lock !== "object" ||
    lock === null ||
    Array.isArray(lock)
  ) {
    throw new ManifestParseError(`Unexpected structure in ${relPath}`);
  }

  if (
    lock.packages !== undefined &&
    (
      typeof lock.packages !== "object" ||
      lock.packages === null ||
      Array.isArray(lock.packages)
    )
  ) {
    throw new ManifestParseError(
      `Invalid packages structure in ${relPath}`
    );
  }

  const packages = lock.packages ?? {};
  const root = packages[""] as LockRoot | undefined;

  const directNames = new Set([
    ...Object.keys(root?.dependencies ?? {}),
    ...Object.keys(root?.devDependencies ?? {}),
    ...Object.keys(root?.optionalDependencies ?? {}),
  ]);

  const marker = "node_modules/";
  const deps: DeclaredDependency[] = [];

  for (const [key, meta] of Object.entries(packages)) {
    if (
      !key ||
      !meta ||
      typeof meta !== "object" ||
      meta.link ||
      typeof meta.version !== "string" ||
      !meta.version
    ) {
      continue;
    }

    const idx = key.lastIndexOf(marker);

    if (idx === -1) continue;

    const name = key.slice(idx + marker.length);

    if (!name) continue;

    deps.push({
      ecosystem: "npm",
      name,
      version: meta.version,
      manifestPath: relPath,
      direct: directNames.has(name) && key === `${marker}${name}`,
    });
  }

  return deps;
}

/**
 * requirements.txt:
 * Only exact name==version pins are resolvable without running pip.
 */
export async function parseRequirementsTxt(
  workspaceDir: string,
  relPath = "requirements.txt"
): Promise<DeclaredDependency[]> {
  const raw = await readOptional(workspaceDir, relPath);

  if (raw === undefined) return [];

  const deps: DeclaredDependency[] = [];

  for (const line of raw.split(/\r?\n/)) {
    const m = line
      .split("#")[0]!
      .trim()
      .match(
        /^([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[^\]]*\])?\s*==\s*([^\s;]+)/
      );

    if (m) {
      deps.push({
        ecosystem: "pypi",
        name: m[1]!.toLowerCase(),
        version: m[2]!,
        manifestPath: relPath,
        direct: true,
      });
    }
  }

  // Sprint 2 TODO:
  // Report unpinned dependencies and support additional lockfile formats.
  return deps;
}

/** Check whether a target is strictly inside the workspace root. */
function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);

  return (
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(".." + path.sep) &&
    !path.isAbsolute(relative)
  );
}

/**
 * Read a file only if its resolved real path stays inside the workspace.
 * Symbolic links pointing outside the workspace are rejected.
 */
async function readOptional(
  workspaceDir: string,
  relPath: string
): Promise<string | undefined> {
  if (relPath.includes("\0")) {
    throw new PathTraversalError("Security: null byte in path");
  }

  const root = path.resolve(workspaceDir);
  const full = path.resolve(root, relPath);

  if (!isInside(root, full)) {
    throw new PathTraversalError(
      `Security: path traversal detected (${relPath})`
    );
  }

  let realRoot: string;
  let realFull: string;

  try {
    realRoot = await realpath(root);
    realFull = await realpath(full);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }

    throw err;
  }

  if (!isInside(realRoot, realFull)) {
    throw new PathTraversalError(
      `Security: symlink escapes scan root (${relPath})`
    );
  }

  return readFile(realFull, "utf8");
}