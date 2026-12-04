export class BrowserApiError extends Error {
  public readonly status: number;
  public readonly rule?: string;
  public readonly code?: string;

  constructor(status: number, message: string, rule?: string, code?: string) {
    super(message);
    this.name = "BrowserApiError";
    this.status = status;
    this.rule = rule;
    this.code = code;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const response = await fetch(path, {
    ...options,
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
  });

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const errObj =
      payload && typeof payload === "object"
        ? (payload as { error?: string; rule?: string; code?: string })
        : {};
    throw new BrowserApiError(
      response.status,
      errObj.error ?? `Request failed with status ${response.status}`,
      errObj.rule,
      errObj.code
    );
  }

  return payload as T;
}
