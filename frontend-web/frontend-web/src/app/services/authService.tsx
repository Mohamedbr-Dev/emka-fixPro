import getCookie from '../utils/getCookie';
import setCookie from '../utils/setCookie';
import refreshSession from '../utils/session';
import API from './apiConfig';

// The JWTs live in HttpOnly cookies set by Django: this code never sees them.

export const login = async (email: string, password: string) => {
  const response = await fetch('/django/api/login/', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
    credentials: 'include',
  });

  if (!response.ok) {
    throw Object.assign(new Error('Failed to login'), { status: response.status });
  }
};

// Roles a visitor may try without an account; empty when the demo is off.
export const demoRoles = async (): Promise<string[]> => {
  const response = await fetch('/django/api/demo-login/');
  if (response.status >= 500) throw new Error('The server is not ready');
  return response.ok ? (await response.json()).roles : [];
};

export const loginDemo = async (role: string) => {
  const response = await fetch('/django/api/demo-login/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role }),
    credentials: 'include',
  });
  if (!response.ok) {
    throw Object.assign(new Error('Failed to enter the demo'), { status: response.status });
  }
};

export const logout = async () => {
  try {
    await fetch('/django/api/logout/', {
      method: 'POST',
      credentials: 'include',
    });
  } catch (error) {
    console.error("Error during logout request:", error);
  } finally {
    setCookie('csrftoken', '', -1);
    localStorage.removeItem("user");
  }
};

export const getAuthStatus = async () => {
  // Django sets this readable cookie at login, so without it there is no
  // session and the request can be skipped.
  if (!getCookie('csrftoken')) {
    return null;
  }

  try {
    const fetchStatus = () => fetch('/django/api/status/', { credentials: "include" });

    let response = await fetchStatus();
    if (response.status === 401) {
      // expired access token: renew the session and ask again
      await refreshSession();
      response = await fetchStatus();
    }

    if (response.status === 401) {
      return null;
    }
    if (!response.ok) {
      throw new Error('Failed to fetch auth status');
    }

    const data = await response.json();
    return data.user || null;
  } catch (error) {
    console.error("Error fetching auth status:", error);
    return null;
  }
};

// جلب بيانات المستخدم
export const getUser = async () => {
  try {
    const user = await getAuthStatus();
    return user;
  } catch (error) {
    console.error("Error fetching user data:", error);
    return null;
  }
};

interface User {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  role: string;
  email: string;
  numidentif: string;
  numtel: string;
  image: string | null;
}

export async function updateUser(updatedUser: User, formData: FormData) {
  const response = await API.put<User>(`/utilisateurs/${updatedUser.id}/`, formData);
  return response.data;
}
