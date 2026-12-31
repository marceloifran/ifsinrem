import { createContext, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { queryClient } from '@/lib/queryClient';
import { loadCompanyPermissions } from '@/services/permissionService';
import { resolveUserRole } from '@/lib/userRoles';

type UserProfile = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  whatsapp_enabled: boolean;
  plan: 'starter' | 'professional' | 'enterprise';
  max_users: number;
  company_id: string | null;
  company_name?: string | null;
  company_cuit?: string | null;
  company_country?: string | null;
  logo_url?: string | null;
  role?: string;
  is_frozen?: boolean;
};

type UserData = {
  profile: UserProfile | null;
  isAdmin: boolean;
};

interface AuthContextType {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  isAdmin: boolean;
  profile: UserProfile | null;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, name: string, inviteToken: string) => Promise<{ data: { user: User | null; session: Session | null } | null; error: Error | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const authUserQueryKey = (userId: string) => ['auth', 'user', userId] as const;

const fetchUserData = async (userId: string): Promise<UserData> => {
  const [profileRes, roleRes] = await Promise.all([
    supabase
      .from('profiles')
      .select('id,name,email,phone,whatsapp_enabled,plan,max_users,company_id,company:companies(*)')
      .eq('id', userId)
      .maybeSingle(),
    supabase.from('user_roles').select('role').eq('user_id', userId),
  ]);

  if (profileRes.error) throw profileRes.error;
  if (roleRes.error) throw roleRes.error;

  const profileData = profileRes.data;
  const companyData = profileData?.company ?? null;
  const role = resolveUserRole(roleRes.data ?? []) ?? 'operativo';
  const isAdmin = role === 'admin' || role === 'owner';
  if (profileData?.company_id) {
    loadCompanyPermissions(profileData.company_id, companyData && 'role_permissions' in companyData ? companyData.role_permissions : null);
  }
  const companyStatus = companyData && 'status' in companyData ? companyData.status : undefined;

  return {
    isAdmin,
    profile: profileData
      ? {
          id: profileData.id,
          name: profileData.name,
          email: profileData.email,
          phone: profileData.phone || null,
          whatsapp_enabled: profileData.whatsapp_enabled || false,
          plan: profileData.plan as UserProfile['plan'],
          max_users: profileData.max_users ?? 10,
          company_id: profileData.company_id || null,
          company_name: companyData?.name || profileData.name,
          company_cuit: companyData?.cuit || null,
          company_country: companyData?.country || 'AR',
          logo_url: companyData?.logo_url || null,
          role,
          is_frozen: companyStatus === 'frozen',
        }
      : null,
  };
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const activeUserId = useRef<string | null>(null);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const previousUserId = activeUserId.current;
        const userId = session?.user?.id ?? null;
        activeUserId.current = userId;
        setSession(session);
        setUser(session?.user ?? null);

        if (previousUserId !== userId) {
          queryClient.clear();
          setProfile(null);
          setIsAdmin(false);
          setIsLoading(!!userId);
        }

        if (!userId) {
          setProfile(null);
          setIsAdmin(false);
          setIsLoading(false);
          return;
        }

        void loadUserData(userId);
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  const loadUserData = async (userId: string) => {
    try {
      const userData = await queryClient.fetchQuery({
        queryKey: authUserQueryKey(userId),
        queryFn: () => fetchUserData(userId),
        staleTime: 5 * 60 * 1000,
        retry: false,
      });

      if (activeUserId.current !== userId) return;
      setProfile(userData.profile);
      setIsAdmin(userData.isAdmin);
    } catch (error) {
      if (activeUserId.current !== userId) return;
      console.error('Error fetching user data:', error);
      setProfile(null);
      setIsAdmin(false);
    } finally {
      if (activeUserId.current === userId) setIsLoading(false);
    }
  };

  const refreshProfile = async () => {
    if (user) {
      await queryClient.invalidateQueries({ queryKey: authUserQueryKey(user.id), exact: true });
      await loadUserData(user.id);
    }
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error as Error | null };
  };

  const signUp = async (
    email: string,
    password: string,
    name: string,
    inviteToken: string
  ) => {
    const redirectUrl = `${window.location.origin}/`;

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectUrl,
        data: {
          name,
          invite_token: inviteToken
        }
      }
    });
    return {
      data: data ? { user: data.user, session: data.session } : null,
      error: error as Error | null
    };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    queryClient.clear();
    setUser(null);
    setSession(null);
    setProfile(null);
    setIsAdmin(false);
  };

  return (
    <AuthContext.Provider value={{
      user,
      session,
      isLoading,
      isAdmin,
      profile,
      signIn,
      signUp,
      signOut,
      refreshProfile
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
