import getCookie from "./getCookie";

// Header Django requires on every non-GET request authenticated by cookie.
export default function csrfHeader(): Record<string, string> {
  const token = getCookie("csrftoken");
  return token ? { "X-CSRFToken": token } : {};
}
