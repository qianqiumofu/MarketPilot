const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api";

let adminToken = "";
export function setAdminToken(value: string) { adminToken = value.trim(); }

export async function apiResult<T>(path: string, init?: RequestInit): Promise<{data:T; etag:string|null}> {
  const headers = new Headers(init?.headers);
  if (adminToken) headers.set("Authorization", "Bearer " + adminToken);
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(typeof body.detail === "string" ? body.detail : `请求未完成 (${response.status})，请检查输入`);
  }
  return {data: await response.json() as T, etag: response.headers.get("ETag")};
}

export function json(body: unknown): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  return (await apiResult<T>(path, init)).data;
}
