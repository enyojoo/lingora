/** What an auth form returns when it did not succeed. Passwords are never sent back; `n` changes on every failure. */
export type AuthState = {
  n: number;
  error: "denied" | "limited" | "failed" | "name" | "native" | "short" | "consent" | "weak" | "closed" | null;
  email: string;
  name: string;
  native: string;
};
export const emptyAuth: AuthState = { n: 0, error: null, email: "", name: "", native: "" };
