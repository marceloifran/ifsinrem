import { useState, useEffect, useRef, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Field, LoadingRows, Page, PageHeader, Rise, useShortDate, useTx } from "@/components/app/kit";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { getCompanyDetails, updateCompanyDetails, uploadCompanyLogo, removeCompanyLogo, type Company } from "@/services/companyService";

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-14 gap-y-7 border-t border-landing-line pt-9 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
      <div className="flex flex-col gap-2">
        <h2 className="text-[26px] font-semibold leading-[1.1] tracking-[-0.04em]">{title}</h2>
        <p className="max-w-[32ch] text-[15px] text-landing-soft">{description}</p>
      </div>
      <div className="flex min-w-0 flex-col gap-5">{children}</div>
    </section>
  );
}

const UserSettings = () => {
    const queryClient = useQueryClient();
    const tx = useTx();
    const shortDate = useShortDate();
    const { user, profile, isLoading: authLoading, refreshProfile } = useAuth();
    const [isLoading, setIsLoading] = useState(false);
    const [name, setName] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');

    // Company & Logo state
    const [company, setCompany] = useState<Company | null>(null);
    const [loadingCompany, setLoadingCompany] = useState(true);
    const [savingCompany, setSavingCompany] = useState(false);
    const [uploadingLogo, setUploadingLogo] = useState(false);

    const [companyName, setCompanyName] = useState('');
    const [companyCuit, setCompanyCuit] = useState('');
    const [companyAddress, setCompanyAddress] = useState('');
    const [companyCity, setCompanyCity] = useState('');
    const [companyZipCode, setCompanyZipCode] = useState('');
    const [companyState, setCompanyState] = useState('');
    const [companyCountry, setCompanyCountry] = useState('AR');
    const [logoUrl, setLogoUrl] = useState<string | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (profile) {
            setName(profile.name || '');
            if (!companyName && profile.company_name) {
                setCompanyName(profile.company_name);
            }
            if (!companyCuit && profile.company_cuit) {
                setCompanyCuit(profile.company_cuit);
            }
            if (!logoUrl && profile.logo_url) {
                setLogoUrl(profile.logo_url);
            }
        }
    }, [profile]);

    useEffect(() => {
        const fetchCompanyDetails = async () => {
            if (!user || !profile?.company_id) {
                setLoadingCompany(false);
                return;
            }

            try {
                const compData = await getCompanyDetails(profile.company_id);

                if (compData) {
                    setCompany(compData);
                    setCompanyName(compData.name || '');
                    setCompanyCuit(compData.cuit || '');
                    setCompanyAddress(compData.address || '');
                    setCompanyCity(compData.city || '');
                    setCompanyZipCode(compData.zip_code || '');
                    setCompanyState(compData.state || '');
                    setCompanyCountry(compData.country || 'AR');
                    setLogoUrl(compData.logo_url || null);
                }
            } catch (error) {
                console.error('Error fetching company details:', error);
            } finally {
                setLoadingCompany(false);
            }
        };

        if (user) {
            fetchCompanyDetails();
        } else if (!authLoading) {
            setLoadingCompany(false);
        }
    }, [user, profile?.company_id, authLoading]);

    const handleUpdateProfile = async () => {
        if (!name.trim()) {
            toast.error('El nombre no puede estar vacío');
            return;
        }

        try {
            setIsLoading(true);
            const { error } = await supabase
                .from('profiles')
                .update({
                    name: name.trim()
                })
                .eq('id', user?.id);

            if (error) throw error;

            await refreshProfile();
            queryClient.invalidateQueries({ queryKey: ['profile'] });

            toast.success('Perfil actualizado correctamente');
        } catch (error) {
            console.error('Error updating profile:', error);
            toast.error('Error al actualizar el perfil');
        } finally {
            setIsLoading(false);
        }
    };

    const handleSaveCompanyDetails = async () => {
        if (!profile?.company_id) {
            toast.error('No se encontró una empresa asociada a tu usuario');
            return;
        }

        if (!companyName.trim()) {
            toast.error('La Razón Social / Nombre de la empresa es requerida');
            return;
        }

        try {
            setSavingCompany(true);
            const updated = await updateCompanyDetails(profile.company_id, {
                name: companyName.trim(),
                cuit: companyCuit.trim(),
                address: companyAddress.trim(),
                city: companyCity.trim(),
                zip_code: companyZipCode.trim(),
                state: companyState.trim(),
                country: companyCountry,
            });

            setCompany(updated);
            await refreshProfile();
            toast.success('Información corporativa y datos EPP guardados correctamente');
        } catch (error) {
            console.error('Error saving company details:', error);
            toast.error('Error al guardar la información de la empresa');
        } finally {
            setSavingCompany(false);
        }
    };

    const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !profile?.company_id) return;

        if (file.size > 4 * 1024 * 1024) {
            toast.error('La imagen no debe superar los 4MB');
            return;
        }

        try {
            setUploadingLogo(true);
            const newUrl = await uploadCompanyLogo(profile.company_id, file);
            setLogoUrl(newUrl);
            toast.success('Logo empresarial actualizado correctamente');
        } catch (error) {
            console.error('Error uploading company logo:', error);
            toast.error('Error al subir el logo empresarial');
        } finally {
            setUploadingLogo(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleRemoveLogo = async () => {
        if (!profile?.company_id) return;

        try {
            setUploadingLogo(true);
            await removeCompanyLogo(profile.company_id);
            setLogoUrl(null);
            toast.success('Logo eliminado. Se utilizará el diseño estándar en Formulario 299.');
        } catch (error) {
            console.error('Error removing logo:', error);
            toast.error('Error al eliminar el logo');
        } finally {
            setUploadingLogo(false);
        }
    };

    const handleChangePassword = async () => {
        if (!newPassword || !confirmPassword) {
            toast.error('Por favor completa todos los campos de contraseña');
            return;
        }

        if (newPassword !== confirmPassword) {
            toast.error('Las contraseñas no coinciden');
            return;
        }

        if (newPassword.length < 6) {
            toast.error('La contraseña debe tener al menos 6 caracteres');
            return;
        }

        try {
            setIsLoading(true);
            const { error } = await supabase.auth.updateUser({
                password: newPassword
            });

            if (error) throw error;

            toast.success('Contraseña actualizada correctamente');
            setNewPassword('');
            setConfirmPassword('');
        } catch (error) {
            console.error('Error changing password:', error);
            toast.error('Error al cambiar la contraseña');
        } finally {
            setIsLoading(false);
        }
    };

    const hasChanges = name !== profile?.name;
    const hasCompanyChanges = 
        companyName !== (company?.name || '') ||
        companyCuit !== (company?.cuit || '') ||
        companyAddress !== (company?.address || '') ||
        companyCity !== (company?.city || '') ||
        companyZipCode !== (company?.zip_code || '') ||
        companyState !== (company?.state || '') ||
        companyCountry !== (company?.country || 'AR');

    const isInitialLoading = authLoading || (loadingCompany && !company);

  return (
    <AppLayout>
      <Page>
        <PageHeader
          title={tx("Configuración", "Settings")}
          description={tx("Los datos que aparecen en tus planillas y los de tu cuenta.", "The details shown on your forms and those of your account.")}
        />

        {isInitialLoading ? (
          <LoadingRows rows={6} />
        ) : (
          <Rise delay={0.08} className="flex flex-col gap-11">
            <Section title={tx("Empresa", "Company")} description={tx("Van en el encabezado de cada planilla 299.", "Shown in the header of every Form 299.")}>
              <div className="flex flex-wrap items-center gap-[18px]">
                <div className="relative flex h-[84px] w-[84px] shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-landing-edge text-landing-muted">
                  {logoUrl ? (
                    <img src={logoUrl} alt={tx("Logo de la empresa", "Company logo")} className="h-full w-full bg-white object-contain p-1.5" />
                  ) : (
                    <Building2 className="h-[26px] w-[26px]" aria-hidden="true" />
                  )}
                </div>
                <div className="flex flex-col items-start gap-2">
                  <input ref={fileInputRef} type="file" onChange={handleFileSelected} accept="image/png, image/jpeg, image/webp, image/jpg" className="hidden" />
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => fileInputRef.current?.click()} disabled={uploadingLogo}>
                      <Upload aria-hidden="true" />
                      {uploadingLogo ? tx("Un momento...", "One moment...") : logoUrl ? tx("Cambiar logo", "Change logo") : tx("Subir logo", "Upload logo")}
                    </Button>
                    {logoUrl && (
                      <Button type="button" size="sm" variant="ghost" onClick={handleRemoveLogo} disabled={uploadingLogo}>{tx("Quitar", "Remove")}</Button>
                    )}
                  </div>
                  <span className="text-sm text-landing-muted">{tx("PNG, JPG o WebP, hasta 4 MB", "PNG, JPG or WebP, up to 4 MB")}</span>
                </div>
              </div>

              <div className="grid gap-[18px] sm:grid-cols-6">
                <Field className="sm:col-span-3" label={tx("Razón social", "Company name")} htmlFor="companyName">
                  <Input id="companyName" value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
                </Field>
                <Field className="sm:col-span-3" label="CUIT" htmlFor="companyCuit">
                  <Input id="companyCuit" placeholder="30-71234567-8" value={companyCuit} onChange={(e) => setCompanyCuit(e.target.value)} />
                </Field>
                <Field className="sm:col-span-6" label={tx("Dirección", "Address")} htmlFor="companyAddress">
                  <Input id="companyAddress" placeholder={tx("Ej: Av. Industrial 450", "e.g. 450 Industrial Ave")} value={companyAddress} onChange={(e) => setCompanyAddress(e.target.value)} />
                </Field>
                <Field className="sm:col-span-2" label={tx("Localidad", "City")} htmlFor="companyCity">
                  <Input id="companyCity" value={companyCity} onChange={(e) => setCompanyCity(e.target.value)} />
                </Field>
                <Field className="sm:col-span-2" label={tx("Código postal", "Postal code")} htmlFor="companyZipCode">
                  <Input id="companyZipCode" value={companyZipCode} onChange={(e) => setCompanyZipCode(e.target.value)} />
                </Field>
                <Field className="sm:col-span-2" label={tx("Provincia", "Province")} htmlFor="companyState">
                  <Input id="companyState" value={companyState} onChange={(e) => setCompanyState(e.target.value)} />
                </Field>
              </div>

              <div className="rounded-[20px] bg-landing-stage p-4 sm:p-6">
                <div className="mb-3.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-landing-muted">
                  <span>{tx("Encabezado de la planilla 299", "Form 299 header")}</span>
                  <span>{tx("Se actualiza al escribir", "Updates as you type")}</span>
                </div>
                <div className="border border-[#101312] bg-white text-[13px] text-[#101312]">
                  <div className="flex border-b border-[#101312]">
                    <p className="flex-1 p-3.5 font-semibold leading-snug">
                      Constancia de entrega de ropa de trabajo y elementos de protección personal
                      <span className="block font-normal">Resolución SRT 299/2011</span>
                    </p>
                    <div className="flex w-[110px] shrink-0 items-center justify-center break-words border-l border-[#101312] p-2.5 text-center font-semibold sm:w-[150px]">
                      {logoUrl ? <img src={logoUrl} alt="" className="max-h-12 max-w-full object-contain" /> : <span className="min-w-0 break-words">{companyName || "-"}</span>}
                    </div>
                  </div>
                  <div className="grid border-b border-[#101312] sm:grid-cols-[minmax(0,1fr)_230px]">
                    <p className="break-words px-3.5 py-2.5">Razón social: {companyName || "-"}</p>
                    <p className="border-t border-[#101312] px-3.5 py-2.5 sm:border-l sm:border-t-0">CUIT: {companyCuit || "-"}</p>
                  </div>
                  <p className="break-words px-3.5 py-2.5">
                    Dirección: {[companyAddress, companyCity, companyState, companyZipCode && `CP ${companyZipCode}`].filter(Boolean).join(", ") || "-"}
                  </p>
                </div>
              </div>
              <Button className="self-start" onClick={handleSaveCompanyDetails} disabled={savingCompany || !hasCompanyChanges}>
                {savingCompany ? tx("Guardando...", "Saving...") : tx("Guardar datos", "Save details")}
              </Button>
            </Section>

            <Section title={tx("Tu perfil", "Your profile")} description={tx("El email no se puede cambiar.", "The email cannot be changed.")}>
              <div className="grid gap-[18px] sm:grid-cols-2">
                <Field label={tx("Nombre completo", "Full name")} htmlFor="name">
                  <Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
                <div className="flex min-w-0 flex-col gap-2">
                  <span className="text-sm font-medium text-landing-soft">Email</span>
                  <span className="flex min-h-[46px] items-center break-all">{user?.email}</span>
                </div>
              </div>
              <Button className="self-start" variant="outline" onClick={handleUpdateProfile} disabled={isLoading || !name.trim() || !hasChanges}>{tx("Guardar perfil", "Save profile")}</Button>
            </Section>

            <Section title={tx("Contraseña", "Password")} description={tx("Mínimo 6 caracteres.", "At least 6 characters.")}>
              <div className="grid gap-[18px] sm:grid-cols-2">
                <Field label={tx("Contraseña nueva", "New password")} htmlFor="new-password">
                  <Input id="new-password" type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
                </Field>
                <Field label={tx("Repetila", "Repeat it")} htmlFor="confirm-password">
                  <Input id="confirm-password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
                </Field>
              </div>
              <Button className="self-start" variant="outline" onClick={handleChangePassword} disabled={isLoading || !newPassword || !confirmPassword}>{tx("Actualizar contraseña", "Update password")}</Button>
            </Section>

            {user?.created_at && (
              <p className="border-t border-landing-line pt-6 text-sm text-landing-muted">{tx(`Cuenta creada el ${shortDate(user.created_at, true)}.`, `Account created on ${shortDate(user.created_at, true)}.`)}</p>
            )}
          </Rise>
        )}
      </Page>
    </AppLayout>
  );
};

export default UserSettings;
