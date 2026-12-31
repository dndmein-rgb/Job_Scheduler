export type Role = "ADMIN" | "USER";

export type Me = {
  id: string;
  email: string;
  role: Role;
  tenantId: string;
  emailVerified: boolean;
};

export type AuthStatus = "loading" | "authenticated" | "anonymous";

export type AuthState = {
  status: AuthStatus;
  user: Me | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string) => Promise<string>;
  logout: () => Promise<void>;
};