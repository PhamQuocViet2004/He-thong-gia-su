/**
 * Centralized API fetch helper.
 * Automatically attaches the Authorization header from sessionStorage.
 * Use this instead of calling sessionStorage.getItem("token") in every component.
 *
 * Usage:
 *   const data = await apiFetch("/api/classes/1");
 *   const result = await apiFetch("/api/classes/1", { method: "DELETE" });
 */
export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const token = sessionStorage.getItem("token");

  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...(options.headers ?? {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const res = await fetch(url, { ...options, headers });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error ?? `Request failed with status ${res.status}`);
  }

  // Handle 204 No Content
  if (res.status === 204) return undefined as T;

  return res.json() as Promise<T>;
}
