// src/services/apiConfig.ts
import axios from "axios";
import refreshSession from "../utils/session";

const API = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_BASE_URL || "/django",
  withCredentials: true,
  // Django's CSRF cookie/header names
  xsrfCookieName: "csrftoken",
  xsrfHeaderName: "X-CSRFToken",
});

// The access token is short-lived: on 401 renew the session, then retry once.
// The retry happens even when the renewal failed, since another tab may have
// renewed the shared cookies first.
API.interceptors.response.use((response) => response, async (error: any) => {
  const config = error.config;
  if (error.response?.data?.code === "demo") window.dispatchEvent(new Event("demo-refused"));
  if (error.response?.status !== 401 || !config || config._retried) {
    throw error;
  }
  config._retried = true;
  await refreshSession();
  return API.request(config);
});

export default API;
