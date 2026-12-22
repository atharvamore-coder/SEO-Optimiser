import axios from "axios";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import toast from "react-hot-toast";

export const api = axios.create({
  baseURL: import.meta.env.VITE_BACKEND_URL,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export interface User {
  _id: string;
  name: string;
  email: string;
  plan: "free" | "pro";
  analysisCount: number;
  lastAnalysisDate?: string | null;
}

export type AnalysisStatus =
  | "pending"
  | "scraping"
  | "analyzing"
  | "completed"
  | "failed";

export interface Issue {
  severity: "critical" | "warning" | "info";
  category: string;
  title: string;
  description: string;
  fix: string;
}

export interface Analysis {
  _id: string;
  userId?: string;
  url: string;
  overallScore: number;
  categories: {
    technical: number;
    content: number;
    onPage: number;
    performance: number;
  };
  metadata?: {
    title: string;
    description: string;
    canonical: string;
    robots: string;
    language: string;
    viewport: string;
    charset: string;
    openGraph: {
      title: string;
      description: string;
      image: string;
      url: string;
      type: string;
    };
    twitter: {
      card: string;
      title: string;
      description: string;
      image: string;
    };
  };
  headings?: {
    h1: string[];
    h2: string[];
    h3: string[];
  };
  links?: {
    internal: number;
    external: number;
    total: number;
  };
  images?: {
    total: number;
    withAlt: number;
    withoutAlt: number;
  };
  keywords?: Array<{
    word: string;
    count: number;
    density: number;
  }>;
  issues?: Issue[];
  loadTime?: number;
  pageSize?: number;
  wordCount?: number;
  status: AnalysisStatus;
  error?: string | null;
  createdAt: string;
  updatedAt?: string;
}

interface AuthResponse {
  success: boolean;
  token: string;
  user: User;
}

interface UserResponse {
  success: boolean;
  user: User;
}

interface AppContextValue {
  user: User | null;
  loading: boolean;
  register: (name: string, email: string) => Promise<boolean>;
  login: (email: string) => Promise<boolean>;
  logout: () => void;
  loadUser: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

const showRequestError = (error: unknown) => {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      toast.error("Cannot reach the server");
      return;
    }
    const message =
      (error.response.data as { message?: string } | undefined)?.message ||
      "Request failed";
    toast.error(message);
    return;
  }
  toast.error("Cannot reach the server");
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(() =>
    Boolean(localStorage.getItem("token"))
  );

  const loadUser = useCallback(async () => {
    try {
      const { data } = await api.get<UserResponse>("/api/auth/user");
      setUser(data.user);
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 401) {
        localStorage.removeItem("token");
        setUser(null);
      }
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      setLoading(false);
      return;
    }

    let active = true;
    loadUser().finally(() => {
      if (active) {
        setLoading(false);
      }
    });

    return () => {
      active = false;
    };
  }, [loadUser]);

  const register = async (name: string, email: string): Promise<boolean> => {
    try {
      const { data } = await api.post<AuthResponse>("/api/auth/register", {
        name,
        email,
      });
      localStorage.setItem("token", data.token);
      setUser(data.user);
      return true;
    } catch (error) {
      showRequestError(error);
      return false;
    }
  };

  const login = async (email: string): Promise<boolean> => {
    try {
      const { data } = await api.post<AuthResponse>("/api/auth/login", {
        email,
      });
      localStorage.setItem("token", data.token);
      setUser(data.user);
      return true;
    } catch (error) {
      showRequestError(error);
      return false;
    }
  };

  const logout = () => {
    localStorage.removeItem("token");
    setUser(null);
  };

  return (
    <AppContext.Provider
      value={{ user, loading, register, login, logout, loadUser }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
}
