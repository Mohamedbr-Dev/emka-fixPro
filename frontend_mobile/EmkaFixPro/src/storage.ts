import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { Store } from "./api";

// The phone's encrypted storage; the web version is only for development.
const storage: Store = Platform.OS === "web"
  ? {
      get: async (key) => localStorage.getItem(`emka.${key}`),
      set: async (key, value) => {
        if (value === null) localStorage.removeItem(`emka.${key}`);
        else localStorage.setItem(`emka.${key}`, value);
      },
    }
  : {
      get: (key) => SecureStore.getItemAsync(key),
      set: (key, value) => (value === null ? SecureStore.deleteItemAsync(key) : SecureStore.setItemAsync(key, value)),
    };

export default storage;
