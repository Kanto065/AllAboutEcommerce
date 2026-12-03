// TEST ONLY. A Vite plugin that swaps Firebase sign-in for a pretend one while building the local test shop:
// the "token" is just an email address, which only the local test API accepts. No passwords, keys or accounts.
const provider = (defaultUser) => `
import { createContext, useState } from "react";
export const AuthContext = createContext(null);
export default function AuthProvider({ children }) {
  const [email, setEmail] = useState(() => localStorage.getItem("test-user") ?? ${JSON.stringify(defaultUser)});
  const sign = (next) => {
    localStorage.setItem("test-user", next);
    setEmail(next);
    return Promise.resolve({ user: { email: next } });
  };
  const nothing = () => Promise.resolve();
  const value = {
    user: email ? { email, displayName: email.split("@")[0] } : null, loading: false,
    userLogin: sign, createUser: sign, logOut: () => sign(""),
    googleLogin: () => sign("alice@shop.test"), facebookLogin: () => sign("alice@shop.test"),
    forgotPassword: nothing, updateUser: nothing, setUserLocation: () => {}, userCurrentPath: null, userData: null, setUserData: () => {},
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
`;
const config = (defaultUser) => `
export default {
  get currentUser() {
    const email = localStorage.getItem("test-user") ?? ${JSON.stringify(defaultUser)};
    return email ? { email, getIdToken: async () => email } : null;
  },
};
`;

export function fakeSignIn(defaultUser) {
  const swaps = { "/src/Providers/AuthProvider.jsx": provider, "/src/Providers/Firebase/FirebaseConfig.js": config };
  const swapped = new Set();
  return {
    name: "test-only-fake-sign-in",
    enforce: "pre",
    load(id) {
      const hit = Object.keys(swaps).find((end) => id.replace(/\\/g, "/").endsWith(end));
      if (!hit) return null;
      swapped.add(hit);
      return swaps[hit](defaultUser);
    },
    buildEnd() {
      // never fall back to the real sign-in by accident if those files move
      if (swapped.size !== Object.keys(swaps).length) throw new Error("The test shop could not replace the real sign-in");
    },
  };
}
