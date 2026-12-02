import axios from "axios";
import auth from "../Providers/Firebase/FirebaseConfig";

// Same-origin by default: the site serves the API under /api and images under /uploads
// (Caddy in production, the Vite proxy in development).
export const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || "/api/",
});

// Send the signed-in user's Firebase ID token so the API knows who is calling.
api.interceptors.request.use(async (config) => {
    const token = await auth.currentUser?.getIdToken();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
});

const useAxiosPublic = () => api;

export default useAxiosPublic;
