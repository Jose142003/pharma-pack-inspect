import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
  useCallback,
} from 'react';
import * as DB from '../database';
import { hashPassword, verifyPassword } from '../utils/crypto';

export interface User {
  id: string;
  username: string;
  email: string;
  profilePhoto: string | null;
  createdAt: number;
  tutorialCompleted: boolean;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isFirstLaunch: boolean;
  tutorialSkipped: boolean;
  login: (email: string, password: string) => Promise<string | null>;
  register: (username: string, email: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<User>) => Promise<void>;
  completeTutorial: () => Promise<void>;
  dismissTutorial: () => void;
  deleteAccount: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<string | null>;
  inspectionCount: number;
  refreshInspectionCount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>(null!);

const PREF_CURRENT_USER = 'current_user_id';
const PREF_FIRST_LAUNCH = 'first_launch';

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

function toUser(stored: DB.StoredUser): User {
  return {
    id: stored.id,
    username: stored.username,
    email: stored.email,
    profilePhoto: stored.profile_photo,
    createdAt: stored.created_at,
    tutorialCompleted: stored.tutorial_completed === 1,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isFirstLaunch, setIsFirstLaunch] = useState(false);
  const [inspectionCount, setInspectionCount] = useState(0);
  const [tutorialSkipped, setTutorialSkipped] = useState(false);

  useEffect(() => {
    init();
  }, []);

  async function init() {
    try {
      const firstLaunch = await DB.getPreference(PREF_FIRST_LAUNCH);
      if (firstLaunch === null) {
        setIsFirstLaunch(true);
        await DB.savePreference(PREF_FIRST_LAUNCH, 'false');
      }

      const userId = await DB.getPreference(PREF_CURRENT_USER);
      if (userId) {
        const stored = await DB.findUserById(userId);
        if (stored) {
          const userData = toUser(stored);
          setUser(userData);
          await DB.savePreference(PREF_CURRENT_USER, userData.id);
        } else {
          await DB.deletePreference(PREF_CURRENT_USER);
        }
      }
    } catch (e) {
      console.error('Auth init error:', e);
    } finally {
      setIsLoading(false);
    }
  }

  async function refreshInspectionCount() {
    if (!user) return;
    const history = await DB.getInspectionHistory(user.id, 9999);
    setInspectionCount(history.length);
  }

  useEffect(() => {
    if (user) refreshInspectionCount().catch(() => {});
  }, [user]);

  const login = useCallback(async (email: string, password: string): Promise<string | null> => {
    try {
      const found = await DB.findUserByEmail(email);
      if (!found) return 'Usuario no encontrado';

      const valid = await verifyPassword(password, found.password);
      if (!valid) return 'Contraseña incorrecta';

      const userData = toUser(found);
      setUser(userData);
      await DB.savePreference(PREF_CURRENT_USER, userData.id);
      return null;
    } catch (e) {
      console.warn('Error en login:', e);
      return 'Error al iniciar sesión: ' + (e instanceof Error ? e.message : String(e));
    }
  }, []);

  const register = useCallback(
    async (username: string, email: string, password: string): Promise<string | null> => {
      try {
        const emailLower = email.toLowerCase();
        const usernameLower = username.toLowerCase();

        const existingEmail = await DB.findUserByEmail(emailLower);
        if (existingEmail) return 'El email ya está registrado';

        const existingUser = await DB.findUserByUsername(usernameLower);
        if (existingUser) return 'El usuario ya existe';

        const id = generateId();
        const hashed = await hashPassword(password);
        await DB.createUser(id, usernameLower, emailLower, hashed);

        const userData: User = {
          id,
          username: usernameLower,
          email: emailLower,
          profilePhoto: null,
          createdAt: Date.now(),
          tutorialCompleted: false,
        };

        setUser(userData);
        await DB.savePreference(PREF_CURRENT_USER, userData.id);
        return null;
      } catch (e) {
        console.warn('Error en register:', e);
        return 'Error al registrarse: ' + (e instanceof Error ? e.message : String(e));
      }
    },
    []
  );

  const logout = useCallback(async () => {
    setUser(null);
    setInspectionCount(0);
    await DB.deletePreference(PREF_CURRENT_USER);
  }, []);

  const updateProfile = useCallback(
    async (updates: Partial<User>) => {
      if (!user) return;
      const updated = { ...user, ...updates };
      setUser(updated);

      const dbUpdates: Partial<{
        username: string;
        email: string;
        profile_photo: string | null;
        tutorial_completed: number;
      }> = {};
      if (updates.username !== undefined) dbUpdates.username = updates.username;
      if (updates.email !== undefined) dbUpdates.email = updates.email;
      if (updates.profilePhoto !== undefined) dbUpdates.profile_photo = updates.profilePhoto;
      if (updates.tutorialCompleted !== undefined)
        dbUpdates.tutorial_completed = updates.tutorialCompleted ? 1 : 0;

      await DB.updateUser(user.id, dbUpdates);
    },
    [user]
  );

  const completeTutorial = useCallback(async () => {
    await updateProfile({ tutorialCompleted: true });
  }, [updateProfile]);

  const dismissTutorial = useCallback(() => {
    setTutorialSkipped(true);
  }, []);

  const deleteAccount = useCallback(async () => {
    if (!user) return;
    await DB.deleteUser(user.id);
    await logout();
  }, [user, logout]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<string | null> => {
      if (!user) return 'No hay usuario autenticado';
      const stored = await DB.findUserById(user.id);
      if (!stored) return 'Usuario no encontrado';

      const valid = await verifyPassword(currentPassword, stored.password);
      if (!valid) return 'Contraseña actual incorrecta';

      const hashed = await hashPassword(newPassword);
      await DB.updateUser(user.id, { password: hashed });
      return null;
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
          user,
        isLoading,
        isFirstLaunch,
        tutorialSkipped,
        login,
        register,
        logout,
        updateProfile,
        completeTutorial,
        dismissTutorial,
        deleteAccount,
        changePassword,
        inspectionCount,
        refreshInspectionCount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
