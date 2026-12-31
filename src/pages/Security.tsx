import { useReducedMotion } from "framer-motion";
import { Rise, Status, useDocumentTitle, useTx } from "@/components/app/kit";
import { PublicRows, PublicSite } from "@/components/app/PublicSite";
import { QrCode, Signature } from "@/components/landing/shared";

export default function Security() {
  const tx = useTx();
  const reduceMotion = useReducedMotion();
  useDocumentTitle(tx("Seguridad", "Security"));

  return (
    <PublicSite closing={tx("¿Tenés un requisito técnico? Lo vemos juntos.", "Have a technical requirement? Let's go over it together.")}>
      <section className="grid items-center gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-14">
        <Rise className="flex flex-col gap-5">
          <h1 className="text-balance text-[42px] font-semibold leading-[1.02] tracking-[-0.05em] md:text-[76px]">
            {tx("Cada firma deja una huella", "Every signature leaves a fingerprint")}
          </h1>
          <p className="max-w-[44ch] text-[19px] text-landing-soft">
            {tx(
              "Al firmar, el servidor calcula una huella SHA-256 de la firma y los datos de la entrega. Queda en la constancia, junto al QR.",
              "When someone signs, the server computes a SHA-256 fingerprint of the signature and the delivery details. It stays on the record, next to the QR code.",
            )}
          </p>
        </Rise>
        <Rise delay={0.1} className="rounded-[28px] bg-landing-stage p-5 sm:p-8">
          <div className="flex flex-col gap-[18px] rounded-2xl bg-landing-card p-6">
            <div className="flex items-start justify-between gap-4">
              <Status kind="ok" className="text-base">{tx("Entrega firmada", "Signed delivery")}</Status>
              <QrCode label={tx("QR de ejemplo", "Sample QR code")} className="h-[72px] w-[72px]" />
            </div>
            <div className="border-b border-dashed border-landing-edge">
              <Signature drawn instant={!!reduceMotion} label={tx("Firma de ejemplo", "Sample signature")} />
            </div>
            <p className="break-all font-mono text-sm text-landing-soft">9f2c41d07be35a86c1f4e2970b6d8a53417ce9f20a5b83d6e4170c92fbe07ab3</p>
            <p className="text-sm text-landing-muted">{tx("Datos de ejemplo.", "Sample data.")}</p>
          </div>
        </Rise>
      </section>

      <PublicRows
        title={tx("Cómo se cuida la información", "How information is protected")}
        rows={[
          [tx("Conexión cifrada", "Encrypted connection"), tx("Los datos viajan cifrados entre tus dispositivos y nuestros servidores.", "Data travels encrypted between your devices and our servers.")],
          [
            tx("Firma con contexto", "Signatures with context"),
            tx(
              "Cada firma queda con fecha, dispositivo y un QR para consultarla. Su alcance jurídico depende del caso y de la normativa aplicable.",
              "Each signature is stored with its date, device and a QR code to look it up. Its legal scope depends on the case and applicable regulations.",
            ),
          ],
          [tx("Cada empresa ve lo suyo", "Each company sees its own data"), tx("Los datos de una empresa están separados de los de las demás.", "One company's data is kept separate from everyone else's.")],
          [
            tx("Permisos por rol", "Permissions by role"),
            tx("Dueño, administrador, supervisor y operario entran solo a lo que les corresponde.", "Owner, administrator, supervisor and worker only reach what they should."),
          ],
        ]}
      />
    </PublicSite>
  );
}
