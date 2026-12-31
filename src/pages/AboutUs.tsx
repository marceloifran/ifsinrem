import { ExternalLink } from "lucide-react";
import { Rise, TwoLines, useDocumentTitle, useTx } from "@/components/app/kit";
import { PublicRows, PublicSite } from "@/components/app/PublicSite";
import { Reveal } from "@/components/landing/shared";
import { Button } from "@/components/ui/button";

const IPROUP_URL = "https://www.iproup.com/startups/71259-startup-saltena-digitaliza-entregas-de-elementos-de-seguridad-y-se-expande-por-el-mundo";

export default function AboutUs() {
  const tx = useTx();
  useDocumentTitle(tx("Nosotros", "About"));

  return (
    <PublicSite closing={tx("Contanos cómo entregás EPP hoy.", "Tell us how you deliver PPE today.")}>
      <Rise>
        <h1 className="max-w-[940px] text-balance text-[42px] font-semibold leading-[1.02] tracking-[-0.05em] md:text-[76px]">
          {tx("Nació de ver a una madre volver a casa con carpetas llenas de planillas", "It began with a mother coming home with folders full of forms")}
        </h1>
      </Rise>

      <Rise delay={0.1}>
        <section className="grid items-center gap-10 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:gap-14">
          <figure className="flex flex-col gap-3.5">
            <img
              src="/images/marcelo-ifran-iproup.webp"
              alt={tx("Marcelo Ifrán Singh, fundador de ifsinrem", "Marcelo Ifrán Singh, founder of ifsinrem")}
              className="h-[380px] w-full rounded-[28px] object-cover object-[38%_50%] md:h-[520px]"
            />
            <figcaption>
              <TwoLines title="Marcelo Ifrán Singh" sub={tx("Fundador y desarrollador principal, General Güemes, Salta", "Founder and lead developer, General Güemes, Salta")} />
            </figcaption>
          </figure>
          <div className="flex flex-col gap-5 text-xl leading-normal">
            <p>
              {tx(
                "La mamá de Marcelo llegaba agotada de trabajar entre fotocopias, planillas de entrega de EPP y pilas de comprobantes para cumplir con la Resolución SRT 299/11.",
                "Marcelo's mother came home worn out from working among photocopies, PPE delivery forms and piles of receipts to comply with SRT Resolution 299/11.",
              )}
            </p>
            <p className="text-landing-soft">
              {tx("Eran horas persiguiendo firmas, archivando biblioratos y buscando un registro cuando llegaba una auditoría.", "It meant hours chasing signatures, filing binders and looking for a record when an audit came.")}
            </p>
            <p className="text-landing-soft">
              {tx("De ahí salió ifsinrem, que hoy conecta la gestión de EPP entre depósitos, obras y equipos industriales.", "That is where ifsinrem came from. Today it connects PPE management across warehouses, sites and industrial teams.")}
            </p>
          </div>
        </section>
      </Rise>

      <PublicRows
        title={tx("Cómo trabajamos", "How we work")}
        rows={[
          [tx("Pensado para la obra", "Made for the job site"), tx("Se carga por voz o con el celular, donde pasa la entrega.", "You record it by voice or phone, right where the delivery happens.")],
          [
            tx("Cada registro se puede comprobar", "Every record can be checked"),
            tx("La constancia lleva firma, fecha, una huella SHA-256 y un QR que cualquiera puede abrir.", "The record carries a signature, a date, a SHA-256 fingerprint and a QR code anyone can open."),
          ],
          [
            tx("La IA ahorra pasos", "AI saves steps"),
            tx("Dictás “entregar dos guantes a Martín” y el sistema prepara la entrega para que la confirmes.", "Say “deliver two gloves to Martín” and the system prepares the delivery for you to confirm."),
          ],
        ]}
      />

      <Reveal className="grid items-center gap-6 border-y border-landing-line py-10 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex flex-col gap-2.5">
          <p className="text-[15px] text-landing-muted">{tx("iProUP, Startups e Innovación", "iProUP, Startups and Innovation")}</p>
          <p lang="es" className="max-w-[24em] text-[24px] font-semibold leading-[1.15] tracking-[-0.04em] sm:text-[28px]">
            “Startup salteña digitaliza entregas de elementos de seguridad y se expande por el mundo”
          </p>
        </div>
        <Button asChild variant="outline" className="justify-self-start">
          <a href={IPROUP_URL} target="_blank" rel="noopener noreferrer">
            <ExternalLink aria-hidden="true" />
            {tx("Leer la nota", "Read the article")}
          </a>
        </Button>
      </Reveal>
    </PublicSite>
  );
}
