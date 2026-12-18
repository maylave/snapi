import { latestReleaseApi, releasesUrl } from "@/config/snapiLinks";

function versionParts(tag: string) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(tag);
  if (!match) throw new Error("Не удалось определить версию релиза.");
  return match.slice(1).map(Number);
}

export async function checkUpdate(currentVersion: string, signal: AbortSignal) {
  const response = await fetch(latestReleaseApi, { signal, cache: "no-store" });
  if (response.status === 403 || response.status === 429) {
    throw new Error("GitHub ограничил запросы. Попробуйте позже или откройте список релизов.");
  }
  if (!response.ok) throw new Error("GitHub не вернул данные о релизе.");
  const release: { tag_name?: unknown } = await response.json();
  if (typeof release.tag_name !== "string") throw new Error("GitHub не указал версию релиза.");

  const latest = versionParts(release.tag_name);
  const current = versionParts(currentVersion);
  const difference = latest.map((part, index) => part - current[index]!).find(part => part !== 0) ?? 0;
  return {
    version: latest.join("."),
    newer: difference > 0,
    url: releasesUrl + "/tag/" + encodeURIComponent(release.tag_name),
  };
}
