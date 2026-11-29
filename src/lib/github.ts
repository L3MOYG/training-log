// Mirror of the local data in a private GitHub repository, one JSON file per document, through the REST API.
// The token is a fine-grained personal access token limited to that repository (Contents: read and write).
export type GH = { owner: string; repo: string; token: string };

const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (s: string) => {
  const bytes = enc.encode(s);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
};
const unb64 = (s: string) => dec.decode(Uint8Array.from(atob(s.replace(/\n/g, "")), (c) => c.charCodeAt(0)));

export class GhError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function api(gh: GH, path: string, init: RequestInit = {}) {
  const res = await fetch(`https://api.github.com/repos/${gh.owner}/${gh.repo}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${gh.token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    let msg = res.statusText;
    try {
      msg = (await res.json()).message || msg;
    } catch {}
    throw new GhError(res.status, msg);
  }
  return res.status === 204 ? null : res.json();
}

const file = (path: string) => `${path}.json`;
const encPath = (p: string) => p.split("/").map(encodeURIComponent).join("/");

export async function repoInfo(gh: GH) {
  const r = await api(gh, "");
  return { private: !!r.private, push: !!r.permissions?.push, branch: r.default_branch as string, empty: r.size === 0 };
}

// path (without .json) → blob sha, for every data file in the default branch.
export async function listTree(gh: GH, branch: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  try {
    const t = await api(gh, `/git/trees/${encodeURIComponent(branch)}?recursive=1`);
    for (const e of t.tree || []) {
      if (e.type === "blob" && /^(plan|settings|(sessions|notes|health)\/[^/]+)\.json$/.test(e.path)) out.set(e.path.replace(/\.json$/, ""), e.sha);
    }
  } catch (e) {
    if (e instanceof GhError && (e.status === 404 || e.status === 409)) return out; // empty repository
    throw e;
  }
  return out;
}

export async function readBlob(gh: GH, sha: string) {
  const b = await api(gh, `/git/blobs/${sha}`);
  return JSON.parse(unb64(b.content));
}

async function currentSha(gh: GH, path: string): Promise<string | undefined> {
  try {
    const r = await api(gh, `/contents/${encPath(file(path))}`);
    return r.sha;
  } catch (e) {
    if (e instanceof GhError && e.status === 404) return undefined;
    throw e;
  }
}

// Creates or replaces one document; returns the new blob sha. A stale sha is refreshed once (last write wins).
export async function writeDoc(gh: GH, path: string, data: any, sha?: string): Promise<string> {
  const body = (s?: string) =>
    JSON.stringify({ message: `${sha ? "Update" : "Add"} ${path}`, content: b64(JSON.stringify(data, null, 1) + "\n"), ...(s ? { sha: s } : {}) });
  try {
    const r = await api(gh, `/contents/${encPath(file(path))}`, { method: "PUT", body: body(sha) });
    return r.content.sha;
  } catch (e) {
    if (e instanceof GhError && (e.status === 409 || e.status === 422)) {
      const s = await currentSha(gh, path);
      const r = await api(gh, `/contents/${encPath(file(path))}`, { method: "PUT", body: body(s) });
      return r.content.sha;
    }
    throw e;
  }
}

export async function deleteDoc(gh: GH, path: string, sha?: string) {
  const s = sha || (await currentSha(gh, path));
  if (!s) return;
  try {
    await api(gh, `/contents/${encPath(file(path))}`, { method: "DELETE", body: JSON.stringify({ message: `Delete ${path}`, sha: s }) });
  } catch (e) {
    if (e instanceof GhError && e.status === 404) return;
    if (e instanceof GhError && (e.status === 409 || e.status === 422)) {
      const s2 = await currentSha(gh, path);
      if (s2) await api(gh, `/contents/${encPath(file(path))}`, { method: "DELETE", body: JSON.stringify({ message: `Delete ${path}`, sha: s2 }) });
      return;
    }
    throw e;
  }
}

export function ghMessage(e: unknown): string {
  if (e instanceof GhError) {
    if (e.status === 401) return "El token no es válido o expiró";
    if (e.status === 403) return "El token no tiene permiso de escritura en el repositorio";
    if (e.status === 404) return "No encuentro el repositorio: revisa el nombre y que el token tenga acceso";
    return `GitHub respondió ${e.status}: ${e.message}`;
  }
  return "Sin conexión con GitHub";
}
