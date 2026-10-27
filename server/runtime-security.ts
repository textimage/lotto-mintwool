type RuntimeVersions = { node?: string; undici?: string };

function atLeast(version: string | undefined, minimum: readonly number[]) {
  if (!version || !/^\d+\.\d+\.\d+$/.test(version)) return false;
  const parts = version.split(".").map(Number);
  if (parts[0] !== minimum[0]) return false;
  for (let i = 1; i < minimum.length; i++) {
    if (parts[i] !== minimum[i]) return parts[i] > minimum[i];
  }
  return true;
}

export function assertSecureRuntime(
  versions: RuntimeVersions = process.versions,
) {
  if (!atLeast(versions.node, [24, 22, 1]))
    throw new Error(
      `Node.js 24.22.1 or newer 24.x is required; found ${versions.node ?? "unknown"}`,
    );
  if (!atLeast(versions.undici, [7, 30, 1]))
    throw new Error(
      `Bundled Undici 7.30.1 or newer 7.x is required; found ${versions.undici ?? "unknown"}`,
    );
  return { node: versions.node!, undici: versions.undici! };
}
