import Constants from "expo-constants";
import { createApi } from "./api";
import storage from "./storage";

// While developing, the API runs on the computer that serves the app (Docker + nginx).
const devServer = __DEV__ && Constants.expoConfig?.hostUri ? `http://${Constants.expoConfig.hostUri.split(":")[0]}/django` : null;

// Where the app connects unless another address was typed in the settings.
export const DEFAULT_SERVER = process.env.EXPO_PUBLIC_API_URL ?? devServer ?? "https://emka-fixpro-api.onrender.com/django";

const api = createApi(storage, (...args) => fetch(...args), DEFAULT_SERVER);
export default api;
