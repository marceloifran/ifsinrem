import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { resolveUserRole } from '@/lib/userRoles';
import { Shield, Eye, Crown, ShieldCheck, User } from 'lucide-react';

type AppRole = Database['public']['Enums']['app_role'];

export interface UserWithRole {
    id: string;
    email: string;
    name: string;
    role: AppRole;
    created_at: string;
}

export const roleLabels: Record<string, string> = {
    owner: 'Propietario / Dueño',
    admin: 'Administrador',
    responsable: 'Supervisor',
    supervisor: 'Supervisor',
    operativo: 'Operario',
    operario: 'Operario',
};

export const roleIcons: Record<string, any> = {
    owner: Crown,
    admin: Shield,
    responsable: ShieldCheck,
    supervisor: ShieldCheck,
    operativo: User,
    operario: User,
};

export async function getAllUsers(): Promise<UserWithRole[]> {
    // Get current user ID
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];

    // Get current user's company_id
    const { data: profile } = await supabase
        .from('profiles')
        .select('company_id')
        .eq('id', user.id)
        .single();

    if (!profile || !profile.company_id) return [];

    // Get all profiles for the same company
    const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, email, name, created_at')
        .eq('company_id', profile.company_id)
        .order('created_at', { ascending: false });

    if (profilesError) throw profilesError;
    if (!profiles || profiles.length === 0) return [];

    const allUserIds = profiles.map(p => p.id);

    // Get all user roles for these users
    const { data: roles, error: rolesError } = await supabase
        .from('user_roles')
        .select('user_id, role')
        .in('user_id', allUserIds);

    if (rolesError) throw rolesError;

    // Create a map of user_id -> role
    const rolesByUser = new Map<string, NonNullable<typeof roles>>();
    for (const role of roles || []) {
        const userRoles = rolesByUser.get(role.user_id) || [];
        userRoles.push(role);
        rolesByUser.set(role.user_id, userRoles);
    }

    // Combine profiles with roles
    return profiles.map(profile => ({
        id: profile.id,
        email: profile.email,
        name: profile.name,
        role: resolveUserRole(rolesByUser.get(profile.id) || []) || 'operativo',
        created_at: profile.created_at,
    }));
}

export interface PendingInvitation {
    email: string;
    role: AppRole;
    token: string;
    created_at: string;
}

export async function getPendingInvitations(): Promise<PendingInvitation[]> {
    // La base solo deja ver las invitaciones de la propia empresa
    const { data, error } = await (supabase as any)
        .from('user_invitations')
        .select('invited_email, role, token, created_at')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

    if (error) throw error;
    return (data || []).map((inv: any) => ({
        email: inv.invited_email,
        role: inv.role,
        token: inv.token,
        created_at: inv.created_at,
    }));
}

/** Enlace con el que la persona invitada crea su cuenta. */
export const invitationLink = (token: string) => `${window.location.origin}/auth?invite=${token}`;

/** Datos de una invitación pendiente. Null si el enlace no existe, se canceló o ya se usó. */
export async function getInvitation(token: string): Promise<{ email: string; company_name: string } | null> {
    if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
    const { data, error } = await (supabase as any).rpc('get_invitation', { p_token: token });
    if (error) throw new Error(error.message);
    return data ?? null;
}

export async function getUserRole(userId: string): Promise<AppRole | null> {
    const { data, error } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId);

    if (error) throw error;
    return resolveUserRole(data || []);
}

/** La base valida quién puede cambiarlo y que quede al menos un administrador. */
export async function updateUserRole(userId: string, newRole: AppRole): Promise<void> {
    const { error } = await (supabase as any).rpc('set_user_role', { p_user_id: userId, p_role: newRole });
    if (error) throw new Error(error.message);
}

export const PLAN_USER_LIMITS: Record<string, number> = {
    starter: 3,
    professional: 15,
    enterprise: -1,
};

export function getPlanMaxUsers(plan: string | null | undefined): number {
    if (!plan) return 3;
    return PLAN_USER_LIMITS[plan] ?? 3;
}

/** Crea la invitación y devuelve su token. La base valida permisos, límite del plan y repetidos. */
export async function inviteUser(email: string, role: AppRole): Promise<string> {
    const { data: token, error } = await (supabase as any).rpc('create_invitation', { p_email: email, p_role: role });
    if (error) throw new Error(error.message);
    return token;
}

/** Manda por correo el enlace de una invitación pendiente. Devuelve el motivo si no salió, o null. */
export async function sendInvitationEmail(token: string): Promise<string | null> {
    try {
        const response = await fetch('/api/send-invitation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token }),
        });
        const body = await response.json().catch(() => null);
        if (response.ok && body?.sent) return null;
        if (body?.error === 'not_configured') return 'El envío de correos todavía no está configurado.';
        if (body?.error === 'invitation') return 'La invitación ya se usó o se canceló.';
    } catch (error) {
        console.error('Error al mandar la invitación:', error);
    }
    return 'No pudimos mandar el correo.';
}

export async function deleteInvitation(token: string): Promise<void> {
    const { data, error } = await (supabase as any)
        .from('user_invitations')
        .delete()
        .eq('token', token)
        .eq('status', 'pending')
        .select('id');
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error('La invitación ya se usó o no tenés permiso para cancelarla.');
}

// ─── SUPERADMIN PLAN & LIMITS MANAGEMENT ─────────────────────────────────────

export interface CompanyPlanOverview {
    id: string;
    name: string;
    cuit: string | null;
    plan: 'starter' | 'professional' | 'enterprise';
    max_users: number;
    user_count: number;
    status: 'active' | 'frozen';
    created_at: string;
    /** Sin dato si la base todavía no tiene 20270101000000_superadmin_invitations.sql */
    has_admin?: boolean;
    pending_admin?: { email: string; token: string } | null;
}

// La clave la valida la base en cada llamada (20261215000000_superadmin_key.sql).
// Sin consultas directas de respaldo: esas correrían con los permisos del usuario.
async function callSuperAdmin(fn: string, args: Record<string, unknown>) {
    const { data, error } = await (supabase as any).rpc(fn, args);
    if (error) throw error;
    return data;
}

export async function getAllCompaniesOverview(key: string): Promise<CompanyPlanOverview[]> {
    const data = await callSuperAdmin('superadmin_companies_overview', { p_key: key });
    return (data as any[]).map((c) => ({
        id: c.id,
        name: c.name,
        cuit: c.cuit,
        plan: c.plan || 'starter',
        max_users: c.max_users ?? getPlanMaxUsers(c.plan),
        user_count: Number(c.user_count || 0),
        status: c.status || 'active',
        created_at: c.created_at,
        has_admin: c.has_admin,
        pending_admin: c.pending_admin,
    }));
}

export async function updateCompanyPlanAndLimits(
    key: string,
    companyId: string,
    plan: 'starter' | 'professional' | 'enterprise'
): Promise<void> {
    await callSuperAdmin('superadmin_update_plan', {
        p_key: key,
        p_company_id: companyId,
        p_plan: plan,
        p_max_users: getPlanMaxUsers(plan),
    });
}

export async function updateCompanyStatus(
    key: string,
    companyId: string,
    status: 'active' | 'frozen'
): Promise<void> {
    await callSuperAdmin('superadmin_set_status', { p_key: key, p_company_id: companyId, p_status: status });
}

export async function deleteCompany(key: string, companyId: string): Promise<void> {
    await callSuperAdmin('superadmin_delete_company', { p_key: key, p_company_id: companyId });
}

/** Invita al administrador de una empresa que no tiene. La invitación anterior deja de servir. */
export async function inviteCompanyAdmin(key: string, companyId: string, email: string): Promise<string> {
    return callSuperAdmin('superadmin_invite_admin', { p_key: key, p_company_id: companyId, p_email: email });
}

/** Crea la empresa y la invitación de su dueño. */
export async function createCompany(
    key: string,
    company: { name: string; plan: CompanyPlanOverview['plan']; adminEmail: string; cuit?: string }
): Promise<{ company_id: string; invite_token: string }> {
    return callSuperAdmin('superadmin_create_company', {
        p_key: key,
        p_name: company.name,
        p_plan: company.plan,
        p_admin_email: company.adminEmail,
        p_cuit: company.cuit || null,
    });
}

export type { AppRole };
