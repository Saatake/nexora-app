import { createContext } from 'react';

export interface User {
  id: string;
  name: string;
  email: string;
  course?: string;
  bio?: string;
  roleType?: string;
  photoUrl?: string;
  featureTags?: string[];
  hasAiAccess?: boolean;
}

export interface AuthContextData {
  user: User | null;
  login: (user: User) => void;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
  isLoading: boolean;
}

export const AuthContext = createContext<AuthContextData>({} as AuthContextData);
