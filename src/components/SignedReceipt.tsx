import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Check } from "lucide-react";
import QRCode from "qrcode";
import { Status, useTx } from "@/components/app/kit";
import { EASE_OUT } from "@/components/landing/shared";
import { signatureDialog } from "@/components/SignaturePad";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export interface SignedDelivery {
  id: string;
  employeeName: string;
  detail: string;
}

/** Cierre de la firma: la constancia ya se puede verificar con el QR. */
export function SignedReceipt({ delivery, onClose }: { delivery: SignedDelivery | null; onClose: () => void }) {
  const tx = useTx();
  // null: todavía se está generando. La ventana se abre con el QR listo.
  const [qr, setQr] = useState<string | null>(null);
  const path = `/verificar-constancia/${delivery?.id}`;

  useEffect(() => {
    setQr(null);
    if (!delivery) return;
    QRCode.toDataURL(`${window.location.origin}/verificar-constancia/${delivery.id}`, { width: 400, margin: 1, color: { dark: "#101312", light: "#ffffff" } })
      .then(setQr)
      .catch((error) => {
        console.error("Error al generar el QR de la constancia:", error);
        setQr("");
      });
  }, [delivery]);

  return (
    <Dialog open={!!delivery && qr !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={signatureDialog}>
        <div className="flex h-full flex-col gap-6 p-5 pt-6 text-[#F0F3F1] sm:p-7">
          <div className="flex flex-col gap-2 pr-10">
            <DialogTitle className="text-[38px] sm:text-[42px]">{delivery?.employeeName}</DialogTitle>
            <DialogDescription className="text-[#B4BAB7]">{delivery?.detail}</DialogDescription>
          </div>
          <motion.div
            className="flex items-center justify-between gap-4 rounded-[22px] bg-landing-card p-[22px] text-landing-ink"
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE_OUT }}
          >
            <div className="flex flex-col gap-2.5">
              <p className="text-[26px] font-semibold leading-[1.1] tracking-[-0.04em]">{tx("Constancia emitida", "Record issued")}</p>
              <Status kind="ok" className="whitespace-normal text-[15px]">{tx("Verificable con el QR", "Verifiable with the QR code")}</Status>
            </div>
            {qr && <img src={qr} alt={tx("QR de la constancia", "QR code of the record")} className="h-24 w-24 shrink-0 rounded-lg" />}
          </motion.div>
          <div className="mt-auto flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-[#62C999] text-[17px] font-semibold text-[#09140F]">
            <Check className="h-[19px] w-[19px]" aria-hidden="true" />
            {tx("Entrega registrada", "Delivery recorded")}
          </div>
          <div className="-mt-3 flex flex-col">
            <Button asChild variant="ghost" className="hover:bg-[#1D221F] hover:text-[#F0F3F1]">
              <Link to={path} target="_blank">{tx("Ver la constancia", "View the record")}</Link>
            </Button>
            <Button variant="ghost" onClick={onClose} className="hover:bg-[#1D221F] hover:text-[#F0F3F1]">{tx("Listo", "Done")}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
