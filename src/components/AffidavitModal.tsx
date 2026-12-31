import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { useTx } from "@/components/app/kit";
import { Button } from "@/components/ui/button";

interface AffidavitModalProps {
  open: boolean;
  employeeName: string;
  /** Recibe el texto que se mostró, para guardarlo con la firma. */
  onAccept: (statement: string) => void;
  onCancel: () => void;
}

export function AffidavitModal({
  open,
  employeeName,
  onAccept,
  onCancel,
}: AffidavitModalProps) {
  const tx = useTx();
  const [isChecked, setIsChecked] = useState(false);

  const statement = tx(
    "La firma en esta pantalla vale como declaración jurada de que recibiste estos elementos de protección personal.",
    "Signing on this screen is a sworn statement that you received this personal protective equipment.",
  );

  const handleAccept = () => {
    setIsChecked(false);
    onAccept(statement);
  };

  const handleCancel = () => {
    setIsChecked(false);
    onCancel();
  };

  return (
    <Dialog open={open} onOpenChange={(val) => !val && handleCancel()}>
      <DialogContent className="max-w-[520px]">
        <DialogHeader>
          <DialogTitle>{tx("Antes de firmar", "Before signing")}</DialogTitle>
          <DialogDescription>{tx(`Primera firma de ${employeeName}`, `First signature of ${employeeName}`)}</DialogDescription>
        </DialogHeader>

        <p className="text-[19px] leading-[1.45] tracking-[-0.01em]">
          {statement}
        </p>
        <p className="text-[15px] text-landing-soft">
          {tx(
            "El registro documenta la entrega según la Resolución SRT 299/2011. Su alcance probatorio depende del caso y de la normativa aplicable.",
            "The record documents the delivery under SRT Resolution 299/2011. Its evidentiary scope depends on the case and applicable regulations.",
          )}
        </p>

        <label className="flex cursor-pointer items-start gap-3.5 rounded-[18px] border border-landing-edge bg-landing-stage p-[18px] leading-snug has-[:checked]:border-landing-ink">
          <input
            type="checkbox"
            checked={isChecked}
            onChange={(e) => setIsChecked(e.target.checked)}
            className="mt-px h-[22px] w-[22px] shrink-0 cursor-pointer accent-landing-ink"
          />
          {tx(
            "Le avisé al trabajador que su firma queda registrada como constancia de entrega.",
            "I told the worker that their signature is recorded as proof of delivery.",
          )}
        </label>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={handleCancel}>{tx("Cancelar", "Cancel")}</Button>
          <Button type="button" disabled={!isChecked} onClick={handleAccept}>{tx("Continuar a la firma", "Continue to signature")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
