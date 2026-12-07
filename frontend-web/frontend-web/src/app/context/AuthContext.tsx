"use client";

import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from "react";
import { getUser, login as loginService, loginDemo as loginDemoService, logout as logoutService } from "../services/authService";

export interface User {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  role: string;
  email: string;
  numidentif: string;
  numtel: string;
  image: string | null;
  demo?: boolean; // a visitor trying the app: see backend/users/demo.py
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginDemo: (role: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true); // the session check, or logging in or out
  const [isLoggedOut, setIsLoggedOut] = useState(false); // تتبع حالة تسجيل الخروج

  // Only the latest check may set the user: the form is usable while the
  // initial session check is still pending.
  const latestCheck = useRef(0);

  const open = async (start: () => Promise<void>) => {
    try {
      latestCheck.current++;
      setLoading(true);
      await start();
      const userData = await getUser();
      setUser(userData);
      setIsLoggedOut(false); // إعادة تعيين حالة تسجيل الخروج
    } catch (error) {
      console.error("Error during login:", error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const login = (email: string, password: string) => open(() => loginService(email, password));
  const loginDemo = (role: string) => open(() => loginDemoService(role));

  const logout = async () => {
    try {
      setLoading(true);
      await logoutService();
      setUser(null);
      setIsLoggedOut(true); // تعيين حالة تسجيل الخروج
    } catch (error) {
      console.error("Error during logout:", error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const fetchUser = async () => {
      if (isLoggedOut) {
        setUser(null);
        setLoading(false);
        return;
      }

      const check = ++latestCheck.current;
      const userData = await getUser(); // null on any failure
      if (check !== latestCheck.current) return;
      setUser(userData);
      setLoading(false);
    };

    fetchUser();
  }, [isLoggedOut]);

  return (
    <AuthContext.Provider value={{ user, loading, login, loginDemo, logout, updateUser: setUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};