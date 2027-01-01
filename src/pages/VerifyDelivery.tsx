import { useEffect, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Download } from "lucide-react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { Loading, preloadImage } from "@/components/app/Loading";
import { EmptyState, Rise, SectionTitle, Stage, Status, TwoLines, useDocumentTitle, useShortDate, useTx } from "@/components/app/kit";
import { PublicFrame } from "@/components/app/PublicFrame";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";
import { getDeliveryVerification, generateForm299PDF, sha256Hex, type DeliveryIntegrity, type EPPDelivery } from "@/services/eppService";

export default function VerifyDelivery() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const tx = useTx();
  const { language } = useLanguage();
  const shortDate = useShortDate();
  useDocumentTitle(tx("Constancia de entrega", "Delivery record"));

  const [loading, setLoading] = useState(true);
  const [qr, setQr] = useState("");
  const [data, setData] = useState<any>(null);
  const [sigUrl, setSigUrl] = useState<string | null>(null);
  const [signatureChanged, setSignatureChanged] = useState(false);

  useEffect(() => {
    if (!id) return;

    const loadVerification = async () => {
      try {
        setLoading(true);
        const res = await getDeliveryVerification(id);
        if (res) {
          setData(res);
          if (res.signature_url) {
            setSigUrl(res.signature_url);
            // La huella de la base cubre los datos; la imagen se compara acá, con el archivo que se muestra.
            const expected = res.delivery.signature_sha256;
            if (expected) {
              await fetch(res.signature_url, { signal: AbortSignal.timeout(8000) })
                .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error(`HTTP ${response.status}`))))
                .then(async (bytes) => setSignatureChanged((await sha256Hex(bytes)) !== expected))
                .catch((error) => console.error("No se pudo comparar la imagen de la firma:", error));
            }
            await preloadImage(res.signature_url);
          }
        }
      } catch (err) {
        console.error("Error loading verification details:", err);
      } finally {
        setLoading(false);
      }
    };

    QRCode.toDataURL(window.location.href, { width: 400, margin: 1, color: { dark: "#101312", light: "#ffffff" } })
      .then(setQr)
      .catch((error) => console.error("Error al generar el QR:", error))
      .then(loadVerification);
  }, [id]);

  if (loading) {
    return (
      <PublicFrame className="max-w-[1040px]">
        <Loading className="min-h-[60vh]" />
      </PublicFrame>
    );
  }

  if (!data || !data.delivery) {
    return (
      <PublicFrame className="max-w-[1040px]">
        <EmptyState
          title={tx("No encontramos esta constancia", "We could not find this record")}
          description={tx("El código no corresponde a ninguna entrega registrada. Revisá que el enlace esté completo.", "The code does not match any recorded delivery. Check that the link is complete.")}
          action={<Button onClick={() => navigate("/")}>{tx("Ir al inicio", "Go to home")}</Button>}
        />
      </PublicFrame>
    );
  }

  const delivery: EPPDelivery = data.delivery;
  const allDeliveries: EPPDelivery[] = data.allDeliveries || [delivery];
  const company = delivery.company || { name: "-", cuit: null };
  const employee = delivery.employee || { name: "-", dni_cuil: "-", job_title: null };
  const signedDelivery = allDeliveries.find(d => d.signature_path && d.status === 'firmado') || delivery;

  const handleDownloadPDF = async () => {
    try {
      await generateForm299PDF(
        { name: company.name || "Empresa", cuit: company.cuit || null },
        {
          id: employee.id || delivery.employee_id,
          company_id: delivery.company_id,
          name: employee.name || "Trabajador",
          dni_cuil: employee.dni_cuil || "-",
          file_number: employee.file_number || null,
          job_title: employee.job_title || null,
          phone: null,
          status: 'activo',
          created_at: '',
          updated_at: '',
          job_description: employee.job_description,
        },
        allDeliveries,
        sigUrl ? { [signedDelivery.id]: sigUrl } : undefined
      );
    } catch (err) {
      console.error("Error downloading PDF:", err);
      toast.error(tx("No pudimos generar el PDF. Probá de nuevo.", "We could not create the PDF. Please try again."));
    }
  };

  const signed = signedDelivery.status === "firmado";
  const integrity: DeliveryIntegrity | undefined = signatureChanged ? "alterada" : data.delivery.integrity;
  const tampered = signed && integrity === "alterada";
  const signedAt = signedDelivery.signed_at
    ? new Date(signedDelivery.signed_at).toLocaleString(language === "en" ? "en-US" : "es-AR", { dateStyle: "medium", timeStyle: "short" })
    : shortDate(signedDelivery.delivery_date, true);

  return (
    <PublicFrame className="max-w-[1040px]">
      <Rise>
        <header className="flex flex-wrap items-end justify-between gap-8">
          <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-4">
            {tampered ? (
              <Status kind="warn" className="text-[17px]">{tx("No coincide con lo firmado", "Does not match what was signed")}</Status>
            ) : signed ? (
              <Status kind="ok" className="text-[17px]">{tx("Entrega firmada", "Signed delivery")}</Status>
            ) : (
              <Status kind="wait" className="text-[17px]">{tx("Falta la firma del trabajador", "The worker has not signed yet")}</Status>
            )}
            <h1 className="text-balance text-[42px] font-semibold leading-[1.02] tracking-[-0.05em] sm:text-[64px]">{tx("Constancia de entrega de EPP", "PPE delivery record")}</h1>
          </div>
          {qr && <img src={qr} alt={tx("QR de esta constancia", "QR code of this record")} className="h-[132px] w-[132px] rounded-xl" />}
        </header>
      </Rise>

      {signed && integrity && (
        <p role="status" className={cn("max-w-[68ch] text-[17px]", tampered ? "font-medium text-landing-warn" : "text-landing-soft")}>
          {integrity === "valida"
            ? tx("Comprobamos la huella: los datos y la firma son los mismos que se registraron al firmar.", "We checked the fingerprint: the data and the signature are the same as when it was signed.")
            : tampered
              ? tx("Los datos o la imagen de la firma cambiaron después de firmar. No uses esta constancia como prueba.", "The data or the signature image changed after signing. Do not use this record as proof.")
              : tx("Esta entrega es anterior a la comprobación automática. No podemos confirmar si cambió después de la firma.", "This delivery predates automatic checking. We cannot confirm whether it changed after signing.")}
        </p>
      )}

      <Stage className="grid gap-7 md:grid-cols-2">
        <dl className="flex flex-col justify-between gap-6">
          <Detail label={tx("Trabajador", "Worker")}>{employee.name}, DNI {employee.dni_cuil}</Detail>
          {employee.job_title && <Detail label={tx("Puesto", "Job title")}>{employee.job_title}</Detail>}
          <Detail label={tx("Empleador", "Employer")}>{company.name}{company.cuit ? `, CUIT ${company.cuit}` : ""}</Detail>
          {signedDelivery.worker_observations && <Detail label={tx("Observaciones del trabajador", "Worker's remarks")}>{signedDelivery.worker_observations}</Detail>}
          <Detail label={signed ? tx("Firmada el", "Signed on") : tx("Entregada el", "Delivered on")}>{signedAt}</Detail>
        </dl>
        <div className="flex flex-col justify-between gap-4 rounded-2xl bg-landing-card p-6">
          {signed && sigUrl ? (
            <img src={sigUrl} alt={tx("Firma del trabajador", "Worker's signature")} className="h-44 w-full rounded-xl bg-white object-contain p-3" />
          ) : (
            <div className="flex h-44 items-end border-b border-dashed border-landing-edge pb-3 text-[15px] text-landing-muted">
              {signed ? tx("La imagen de la firma no está disponible.", "The signature image is not available.") : tx("Todavía sin firma", "Not signed yet")}
            </div>
          )}
          <p className="text-sm text-landing-muted">{tx("Firma del trabajador", "Worker's signature")}</p>
        </div>
      </Stage>

      <Rise delay={0.16}>
        <section>
          <SectionTitle>{tx("Qué recibió", "What they received")}</SectionTitle>
          <ul className="border-t border-landing-line">
            {allDeliveries.map((item, index) => {
              const model = [item.epp_item?.brand, item.epp_item?.type_model].filter(Boolean).join(" ");
              const certification = item.epp_item?.certification_body || (item.epp_item?.certified ? tx(`Homologado: ${item.epp_item.certified}`, `Certified: ${item.epp_item.certified}`) : "");
              return (
                <li key={item.id || index} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-8 gap-y-1 border-b border-landing-line py-5 sm:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_auto_auto]">
                  <TwoLines className="text-[17px]" title={item.epp_item?.name || "EPP"} sub={model} />
                  <span className="order-last text-[15px] text-landing-soft sm:order-none">{certification}</span>
                  <span className="text-[28px] font-semibold leading-none tracking-[-0.04em] tabular-nums">{item.quantity}</span>
                  <span className="order-last text-right text-[15px] text-landing-soft sm:order-none">{shortDate(item.delivery_date, true)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      </Rise>

      <section className="flex flex-col gap-6">
        <dl className="grid gap-6 sm:grid-cols-2">
          <Detail label={tx("Huella SHA-256", "SHA-256 fingerprint")} className="sm:col-span-2">
            {signedDelivery.hash_sha256 ? (
              <span className="font-mono text-[15px] font-normal">{signedDelivery.hash_sha256}</span>
            ) : (
              <span className="font-normal text-landing-soft">
                {signed ? tx("Esta entrega se firmó sin registrar una huella.", "This delivery was signed without recording a fingerprint.") : tx("Se genera al firmar.", "Created when it is signed.")}
              </span>
            )}
          </Detail>
        </dl>
        <p className="max-w-[68ch] text-[15px] text-landing-soft">
          {tx(
            "El registro documenta la entrega con firma electrónica. El alcance jurídico depende del caso y de la normativa aplicable.",
            "This record documents the delivery with an electronic signature. Its legal scope depends on the case and applicable regulations.",
          )}
        </p>
        <div className="flex flex-wrap gap-2.5">
          <Button onClick={handleDownloadPDF}>
            <Download aria-hidden="true" />
            {tx("Descargar formulario 299", "Download Form 299")}
          </Button>
          <Button variant="outline" onClick={() => navigate("/")}>{tx("Ir al inicio", "Go to home")}</Button>
        </div>
      </section>
    </PublicFrame>
  );
}

function Detail({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <dt className="text-sm text-landing-muted">{label}</dt>
      <dd className="break-words text-[17px] font-medium">{children}</dd>
    </div>
  );
}
