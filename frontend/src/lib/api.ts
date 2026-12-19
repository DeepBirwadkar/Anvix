/**
 * Centralized API client for Anvix backend.
 * Uses NEXT_PUBLIC_API_BASE_URL from environment with fallback to localhost:8000.
 * Automatically injects JWT Bearer token from localStorage if present.
 */

function getApiBase(): string {
  const configured = (process.env.NEXT_PUBLIC_API_BASE_URL || "").trim().replace(/\/+$/, "");
  const isVercelHost =
    typeof window !== "undefined" && window.location.hostname.endsWith(".vercel.app");
  if (configured && !(isVercelHost && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(configured))) {
    return configured;
  }
  if (isVercelHost) {
    return "https://anvix-seven.vercel.app";
  }
  return "http://localhost:8000";
}

type RequestOptions = Omit<RequestInit, "body"> & { body?: unknown };

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export function getAuthHeader(): Record<string, string> {
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("anvix_token");
    const storedUser = localStorage.getItem("anvix_user");
    let userId = "";
    if (storedUser) {
      try {
        const u = JSON.parse(storedUser);
        if (u && u.id) userId = u.id;
      } catch {}
    }
    const headers: Record<string, string> = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;
    if (userId) headers["X-User-Id"] = userId;
    return headers;
  }
  return {};
}

/**
 * Extracts a clean, human-readable error message from any FastAPI/fetch error shape.
 * Prevents [object Object] from ever reaching the UI.
 */
function extractApiErrorMessage(json: unknown, statusText: string): string {
  if (!json) return statusText || "Request failed.";

  // FastAPI standard: { "detail": "string" }
  if (typeof json === "string") return json;

  if (typeof json === "object" && json !== null) {
    const obj = json as Record<string, unknown>;

    // { "detail": "some message" }
    if (typeof obj.detail === "string") return obj.detail;

    // { "detail": { "message": "...", "code": "..." } }  — our structured error
    if (obj.detail && typeof obj.detail === "object") {
      const d = obj.detail as Record<string, unknown>;
      if (typeof d.message === "string") return d.message;
      if (typeof d.error === "string") return d.error;
      // Fallback: stringify the inner object
      return JSON.stringify(d);
    }

    // FastAPI validation errors: { "detail": [{ "loc": [...], "msg": "..." }] }
    if (Array.isArray(obj.detail)) {
      const msgs = (obj.detail as Array<{ msg?: string }>)
        .map((e) => e?.msg)
        .filter(Boolean)
        .join("; ");
      return msgs || JSON.stringify(obj.detail);
    }

    // Generic { "error": "...", "message": "..." }
    if (typeof obj.error === "string") return obj.error;
    if (typeof obj.message === "string") return obj.message;
  }

  return statusText || "Request failed.";
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, ...rest } = options;
  const authHeaders = getAuthHeader();

  const res = await fetch(`${getApiBase()}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
      ...(headers as Record<string, string>),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    ...rest,
  });

  if (!res.ok) {
    let errMsg = res.statusText;
    try {
      const json = await res.json();
      errMsg = extractApiErrorMessage(json, res.statusText);
    } catch {
      const text = await res.text().catch(() => "");
      if (text) errMsg = text;
    }
    throw new ApiError(errMsg || "Request failed.", res.status);
  }

  return res.json() as Promise<T>;
}

/** Upload a file (multipart/form-data with auth header). */
async function upload<T>(path: string, formData: FormData): Promise<T> {
  const authHeaders = getAuthHeader();
  const res = await fetch(`${getApiBase()}${path}`, {
    method: "POST",
    headers: {
      ...authHeaders,
    },
    body: formData,
  });

  if (!res.ok) {
    let errMsg = res.statusText;
    try {
      const json = await res.json();
      errMsg = extractApiErrorMessage(json, res.statusText);
    } catch {
      const text = await res.text().catch(() => "");
      if (text) errMsg = text;
    }
    throw new ApiError(errMsg || "Upload failed.", res.status);
  }

  return res.json() as Promise<T>;
}

/** Download a binary file (e.g. DOCX/XLSX/PDF) with auth headers. */
async function download(path: string): Promise<Blob> {
  const authHeaders = getAuthHeader();
  const res = await fetch(`${getApiBase()}${path}`, {
    method: "GET",
    headers: {
      ...authHeaders,
    },
  });

  if (!res.ok) {
    let errMsg = res.statusText;
    try {
      const json = await res.json();
      errMsg = extractApiErrorMessage(json, res.statusText);
    } catch {
      const text = await res.text().catch(() => "");
      if (text) errMsg = text;
    }
    throw new ApiError(errMsg || "Download failed.", res.status);
  }

  return res.blob();
}

export const api = {
  get:      <T>(path: string, opts?: RequestOptions) => request<T>(path, { method: "GET",    ...opts }),
  post:     <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>(path, { method: "POST",   body, ...opts }),
  put:      <T>(path: string, body?: unknown, opts?: RequestOptions) => request<T>(path, { method: "PUT",    body, ...opts }),
  delete:   <T>(path: string, opts?: RequestOptions) => request<T>(path, { method: "DELETE", ...opts }),
  upload:   <T>(path: string, formData: FormData) => upload<T>(path, formData),
  download,
  /** Expose the resolved base URL dynamically for client/SSR diagnostics. */
  get BASE() {
    return getApiBase();
  },
};
