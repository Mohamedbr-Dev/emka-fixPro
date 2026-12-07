import csrfHeader from "./csrfHeader";

let pending: Promise<boolean> | null = null;

// Renews the HttpOnly cookies. Concurrent callers share one request, because
// each refresh token can only be used once.
export default function refreshSession(): Promise<boolean> {
  if (!pending) {
    pending = fetch("/django/api/session/refresh/", {
      method: "POST",
      headers: csrfHeader(),
      credentials: "include",
    })
      .then((response) => response.ok)
      .catch(() => false)
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}
