import { useRef, useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { inkButton, useTx } from "@/components/app/kit";
import { Button } from "@/components/ui/button";

interface SignaturePadProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  employeeName?: string;
  onSave: (signatureDataUrl: string) => void;
  onCancel?: () => void;
  title?: string;
  item?: string;
  quantity?: number;
}

/** En el celular ocupa toda la pantalla; en escritorio, una columna angosta. */
export const signatureDialog =
  "max-w-[440px] gap-0 bg-landing-ground p-0 sm:p-0 [&>button]:text-[#F0F3F1] [&>button]:hover:bg-[#1D221F] max-sm:h-[100dvh] max-sm:max-h-none max-sm:w-full max-sm:rounded-none max-sm:border-0";

export function SignaturePad({
  open,
  onOpenChange,
  employeeName,
  onSave,
  onCancel,
  title,
  item,
  quantity,
}: SignaturePadProps) {
  const tx = useTx();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  // Setup canvas resolution and styling
  const initCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      setTimeout(initCanvas, 100);
      return;
    }

    canvas.width = rect.width * (window.devicePixelRatio || 1);
    canvas.height = rect.height * (window.devicePixelRatio || 1);

    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.scale(window.devicePixelRatio || 1, window.devicePixelRatio || 1);
      ctx.lineWidth = 3.5;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#000000";
    }
  };

  useEffect(() => {
    if (open !== false) {
      const timer = setTimeout(initCanvas, 150);
      return () => clearTimeout(timer);
    }
  }, [open]);

  const getCoordinates = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();

    if ("touches" in e) {
      if (e.touches.length === 0) return { x: 0, y: 0 };
      return {
        x: e.touches[0].clientX - rect.left,
        y: e.touches[0].clientY - rect.top,
      };
    } else {
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    }
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { x, y } = getCoordinates(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    e.preventDefault();

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const { x, y } = getCoordinates(e);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasDrawn(true);
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) return;

    const dataUrl = canvas.toDataURL("image/png");
    onSave(dataUrl);
    clearCanvas();
  };

  const handleClose = () => {
    clearCanvas();
    if (onCancel) onCancel();
    if (onOpenChange) onOpenChange(false);
  };

  const padContent = (
    <div className="flex h-full w-full flex-col gap-6 bg-landing-ground p-5 pt-6 text-[#F0F3F1] sm:p-7">
      <DialogHeader>
        <span className="text-[15px] text-[#B4BAB7]">{title ?? tx("Entrega de EPP", "PPE delivery")}</span>
        <DialogTitle className="text-[38px] sm:text-[42px]">{employeeName || tx("Firma del trabajador", "Worker's signature")}</DialogTitle>
        <DialogDescription className="sr-only">
          {tx("Espacio para firmar la entrega con el dedo o el mouse.", "Space to sign the delivery with a finger or the mouse.")}
        </DialogDescription>
      </DialogHeader>

      {item && (
        <div className="flex justify-between gap-4 border-y border-[#2B302E] py-4 text-[17px]">
          <span>{item}</span>
          {quantity !== undefined && <span className="tabular-nums">{quantity}</span>}
        </div>
      )}

      <div className="mt-auto rounded-[22px] bg-white p-[18px] pb-2 text-[#101312]">
        <div className="h-[min(38dvh,280px)] border-b border-dashed border-[#C6CBC8]">
          <canvas
            ref={canvasRef}
            aria-label={tx("Espacio para firmar", "Signature area")}
            onMouseDown={startDrawing}
            onMouseMove={draw}
            onMouseUp={stopDrawing}
            onMouseLeave={stopDrawing}
            onTouchStart={startDrawing}
            onTouchMove={draw}
            onTouchEnd={stopDrawing}
            className="h-full w-full cursor-crosshair touch-none"
          />
        </div>
        <div className="flex min-h-11 items-center justify-between pt-1.5">
          <span className="text-sm text-[#5E6562]">{tx("Firmá con el dedo", "Sign with your finger")}</span>
          <button type="button" onClick={clearCanvas} disabled={!hasDrawn} className="min-h-11 px-1 text-[15px] font-medium disabled:opacity-40">
            {tx("Borrar", "Clear")}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <Button type="button" size="lg" onClick={handleSave} disabled={!hasDrawn} className={inkButton}>
          {tx("Confirmar entrega", "Confirm delivery")}
        </Button>
        <Button type="button" variant="ghost" onClick={handleClose} className="hover:bg-[#1D221F] hover:text-[#F0F3F1]">
          {tx("Cancelar", "Cancel")}
        </Button>
      </div>
    </div>
  );

  if (open !== undefined) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className={signatureDialog}>{padContent}</DialogContent>
      </Dialog>
    );
  }

  return padContent;
}
