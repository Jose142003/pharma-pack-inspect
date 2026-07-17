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
  accountType: 'personal' | 'empresa';
  needsSubscription?: boolean;
  parentUserId?: string | null;
  role?: string;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isFirstLaunch: boolean;
  tutorialSkipped: boolean;
  login: (email: string, password: string) => Promise<string | null>;
  register: (username: string, email: string, password: string, accountType?: 'personal' | 'empresa') => Promise<string | null>;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<User>) => Promise<void>;
  completeTutorial: () => Promise<void>;
  dismissTutorial: () => void;
  deleteAccount: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<string | null>;
  biometricLogin: () => Promise<string | null>;
  inspectionCount: number;
  refreshInspectionCount: () => Promise<void>;
  addTeamMember: (username: string, email: string, password: string) => Promise<string | null>;
  teamMembers: DB.TeamMember[];
  refreshTeamMembers: () => Promise<void>;
  removeTeamMember: (memberId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType>(null!);

const PREF_CURRENT_USER = 'current_user_id';
const PREF_FIRST_LAUNCH = 'first_launch';

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

async function checkNeedsSubscription(userId: string, accountType: string): Promise<boolean> {
  if (accountType !== 'empresa') return false;
  try {
    const sub = await DB.getSubscription(userId);
    return !sub;
  } catch {
    return true;
  }
}

async function toUser(stored: DB.StoredUser): Promise<User> {
  return {
    id: stored.id,
    username: stored.username,
    email: stored.email,
    profilePhoto: stored.profile_photo,
    createdAt: stored.created_at,
    tutorialCompleted: stored.tutorial_completed === 1,
    accountType: stored.account_type === 'empresa' ? 'empresa' : 'personal',
    needsSubscription: await checkNeedsSubscription(stored.id, stored.account_type),
    parentUserId: stored.parent_user_id,
    role: stored.role,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isFirstLaunch, setIsFirstLaunch] = useState(false);
  const [inspectionCount, setInspectionCount] = useState(0);
  const [tutorialSkipped, setTutorialSkipped] = useState(false);
  const [teamMembers, setTeamMembers] = useState<DB.TeamMember[]>([]);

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
          const userData = await toUser(stored);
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
    const history = await DB.getInspectionHistory(user.id, 9999, true);
    setInspectionCount(history.length);
  }

  useEffect(() => {
    if (user) refreshInspectionCount().catch(() => {});
  }, [user]);

  async function refreshTeamMembers() {
    if (!user || user.accountType !== 'empresa' || user.parentUserId) {
      setTeamMembers([]);
      return;
    }
    try {
      const members = await DB.getTeamMembers(user.id);
      setTeamMembers(members);
    } catch {
      setTeamMembers([]);
    }
  }

  useEffect(() => {
    if (user?.accountType === 'empresa' && !user.parentUserId) {
      refreshTeamMembers().catch(() => {});
    }
  }, [user]);

  const login = useCallback(async (email: string, password: string): Promise<string | null> => {
    try {
      const found = await DB.findUserByEmail(email);
      if (!found) return 'Usuario no encontrado';

      const valid = await verifyPassword(password, found.password);
      if (!valid) return 'Contraseña incorrecta';

      const userData = await toUser(found);
      setUser(userData);
      await DB.savePreference(PREF_CURRENT_USER, userData.id);
      return null;
    } catch (e) {
      console.warn('Error en login:', e);
      return 'Error al iniciar sesión: ' + (e instanceof Error ? e.message : String(e));
    }
  }, []);

  const register = useCallback(
    async (username: string, email: string, password: string, accountType: 'personal' | 'empresa' = 'personal'): Promise<string | null> => {
      try {
        const emailLower = email.toLowerCase();
        const usernameLower = username.toLowerCase();

        const existingEmail = await DB.findUserByEmail(emailLower);
        if (existingEmail) return 'El email ya está registrado';

        const existingUser = await DB.findUserByUsername(usernameLower);
        if (existingUser) return 'El usuario ya existe';

        const id = generateId();
        const hashed = await hashPassword(password);
        await DB.createUser(id, usernameLower, emailLower, hashed, accountType);

        const userData: User = {
          id,
          username: usernameLower,
          email: emailLower,
          profilePhoto: null,
          createdAt: Date.now(),
          tutorialCompleted: false,
          accountType,
          needsSubscription: accountType === 'empresa',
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

  const biometricLogin = useCallback(async (): Promise<string | null> => {
    try {
      const userId = await DB.getPreference('biometric_user_id');
      if (!userId) return 'No hay usuario configurado para inicio biométrico';

      const stored = await DB.findUserById(userId);
      if (!stored) return 'Usuario no encontrado';

      const userData = await toUser(stored);
      setUser(userData);
      await DB.savePreference(PREF_CURRENT_USER, userData.id);
      return null;
    } catch {
      return 'Error al iniciar sesión con huella';
    }
  }, []);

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
        account_type: string;
      }> = {};
      if (updates.username !== undefined) dbUpdates.username = updates.username;
      if (updates.email !== undefined) dbUpdates.email = updates.email;
      if (updates.profilePhoto !== undefined) dbUpdates.profile_photo = updates.profilePhoto;
      if (updates.tutorialCompleted !== undefined)
        dbUpdates.tutorial_completed = updates.tutorialCompleted ? 1 : 0;
      if (updates.accountType !== undefined) dbUpdates.account_type = updates.accountType;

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

  const addTeamMember = useCallback(
    async (username: string, email: string, password: string): Promise<string | null> => {
      if (!user || user.accountType !== 'empresa') return 'Solo cuentas empresa pueden agregar miembros';
      if (user.parentUserId) return 'No tienes permisos para agregar miembros';

      try {
        const count = await DB.getTeamMemberCount(user.id);
        if (count >= 5) return 'Máximo 5 miembros por equipo';

        const emailLower = email.toLowerCase();
        const usernameLower = username.toLowerCase();

        const existingEmail = await DB.findUserByEmail(emailLower);
        if (existingEmail) return 'El email ya está registrado';

        const existingUser = await DB.findUserByUsername(usernameLower);
        if (existingUser) return 'El usuario ya existe';

        const id = generateId();
        const hashed = await hashPassword(password);
        await DB.createUser(id, usernameLower, emailLower, hashed, 'empresa');

        await DB.updateUser(id, {
          parent_user_id: user.id,
          role: 'inspector',
        });

        await refreshTeamMembers();
        return null;
      } catch (e) {
        return 'Error al agregar miembro: ' + (e instanceof Error ? e.message : String(e));
      }
    },
    [user, refreshTeamMembers]
  );

  const removeMember = useCallback(
    async (memberId: string): Promise<void> => {
      await DB.removeTeamMember(memberId);
      await refreshTeamMembers();
    },
    [refreshTeamMembers]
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
        biometricLogin,
        inspectionCount,
        refreshInspectionCount,
        addTeamMember,
        teamMembers,
        refreshTeamMembers,
        removeTeamMember: removeMember,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
