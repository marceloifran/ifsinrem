import { toast } from "sonner";

export async function copyInvitation(link: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(link);
    toast.success("Enlace copiado.");
  } catch {
    toast.error(`No se pudo copiar. El enlace es ${link}`);
  }
}
