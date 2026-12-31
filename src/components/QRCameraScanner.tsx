import { useEffect, useRef, useState } from "react";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "html5-qrcode";
import { Flashlight, SwitchCamera } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useTx } from "@/components/app/kit";
import { signatureDialog } from "@/components/SignaturePad";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";

interface QRCameraScannerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onScanSuccess: (decodedText: string) => void;
  title?: string;
  description?: string;
}

export function QRCameraScanner({
  open,
  onOpenChange,
  onScanSuccess,
  title,
  description,
}: QRCameraScannerProps) {
  const { language } = useLanguage();
  const tx = useTx();

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [activeCameraIndex, setActiveCameraIndex] = useState(0);
  const [torchOn, setTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const readerElementId = "qr-video-reader-container";

  const stopScanner = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        await scannerRef.current.clear();
      } catch (err) {
        console.warn("Error stopping QR scanner:", err);
      } finally {
        scannerRef.current = null;
      }
    }
  };

  const startScanner = async (cameraId?: string) => {
    setErrorMessage(null);
    try {
      await stopScanner();

      const elem = document.getElementById(readerElementId);
      if (!elem) {
        setTimeout(() => startScanner(cameraId), 150);
        return;
      }

      const html5QrCode = new Html5Qrcode(readerElementId, {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      });
      scannerRef.current = html5QrCode;

      let devices = cameras;
      if (devices.length === 0) {
        const availableDevices = await Html5Qrcode.getCameras();
        if (availableDevices && availableDevices.length > 0) {
          devices = availableDevices.map((d) => ({
            id: d.id,
            label: d.label || `Cámara ${d.id}`,
          }));
          setCameras(devices);
        }
      }

      const cameraConfig = cameraId
        ? { deviceId: { exact: cameraId } }
        : { facingMode: "environment" };

      await html5QrCode.start(
        cameraConfig,
        {
          fps: 15,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
            const qrEdge = Math.floor(minEdge * 0.75);
            return { width: qrEdge, height: qrEdge };
          },
          aspectRatio: 1.0,
        },
        (decodedText) => {
          try {
            if (navigator.vibrate) navigator.vibrate(100);
          } catch {}

          let cleanCode = decodedText.trim();
          if (cleanCode.includes("/recepcion/")) {
            const parts = cleanCode.split("/recepcion/");
            cleanCode = parts[parts.length - 1];
          }

          stopScanner();
          onOpenChange(false);
          onScanSuccess(cleanCode);
        },
        () => {}
      );

      try {
        const capabilities = html5QrCode.getRunningTrackCapabilities();
        if ((capabilities as any)?.torch) {
          setHasTorch(true);
        }
      } catch {}
    } catch (err: any) {
      console.error("Error al iniciar cámara QR:", err);
      setErrorMessage(
        err.name === "NotAllowedError" || err.message?.includes("Permission")
          ? (language === "en" ? "Camera access denied. Please allow camera permissions in your browser settings to scan." : "No tenemos permiso para usar la cámara. Activalo en los ajustes del navegador.")
          : (language === "en" ? "Could not access device camera." : "No pudimos abrir la cámara de este dispositivo.")
      );
    }
  };

  const toggleTorch = async () => {
    if (!scannerRef.current || !hasTorch) return;
    try {
      const nextTorch = !torchOn;
      await scannerRef.current.applyVideoConstraints({
        advanced: [{ torch: nextTorch } as any],
      });
      setTorchOn(nextTorch);
    } catch (err) {
      console.warn("Torch toggle failed:", err);
    }
  };

  const switchCamera = async () => {
    if (cameras.length <= 1) return;
    const nextIdx = (activeCameraIndex + 1) % cameras.length;
    setActiveCameraIndex(nextIdx);
    await startScanner(cameras[nextIdx].id);
  };

  useEffect(() => {
    if (open) {
      setErrorMessage(null);
      const timer = setTimeout(() => {
        startScanner();
      }, 200);
      return () => clearTimeout(timer);
    } else {
      stopScanner();
    }
  }, [open]);

  const darkButton = "h-[52px] flex-1 border-[#424C47] text-[#F0F3F1] hover:bg-[#1D221F] hover:text-[#F0F3F1]";
  const corner = "absolute h-11 w-11 border-[#F0F3F1]";

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) {
          stopScanner();
        }
        onOpenChange(isOpen);
      }}
    >
      <DialogContent className={signatureDialog}>
        <div className="flex h-full flex-col gap-6 p-5 pt-6 text-[#F0F3F1] sm:p-7">
          <DialogHeader>
            <DialogTitle className="text-[28px] sm:text-[28px]">{title ?? tx("Escanear remito", "Scan waybill")}</DialogTitle>
            <DialogDescription className="text-[#B4BAB7]">
              {description ?? tx("Encuadrá el QR del remito.", "Frame the QR code on the waybill.")}
            </DialogDescription>
          </DialogHeader>

          <div className="relative my-auto grid aspect-square w-full place-items-center overflow-hidden rounded-[22px] bg-black">
            {errorMessage ? (
              <div role="alert" className="flex flex-col items-center gap-4 p-7 text-center">
                <p className="text-[17px]">{errorMessage}</p>
                <Button variant="outline" onClick={() => startScanner()} className={`${darkButton} flex-none`}>
                  {tx("Reintentar", "Try again")}
                </Button>
              </div>
            ) : (
              <>
                <div id={readerElementId} className="h-full w-full object-cover" />
                <div aria-hidden="true" className="pointer-events-none absolute inset-[12.5%]">
                  <span className={`${corner} left-0 top-0 rounded-tl-[18px] border-l-4 border-t-4`} />
                  <span className={`${corner} right-0 top-0 rounded-tr-[18px] border-r-4 border-t-4`} />
                  <span className={`${corner} bottom-0 left-0 rounded-bl-[18px] border-b-4 border-l-4`} />
                  <span className={`${corner} bottom-0 right-0 rounded-br-[18px] border-b-4 border-r-4`} />
                </div>
              </>
            )}
          </div>

          <div className="flex gap-2.5">
            {hasTorch && (
              <Button variant="outline" onClick={toggleTorch} aria-pressed={torchOn} className={darkButton}>
                <Flashlight aria-hidden="true" /> {torchOn ? tx("Apagar luz", "Light off") : tx("Linterna", "Flashlight")}
              </Button>
            )}
            {cameras.length > 1 && (
              <Button variant="outline" onClick={switchCamera} className={darkButton}>
                <SwitchCamera aria-hidden="true" /> {tx("Cambiar cámara", "Switch camera")}
              </Button>
            )}
            <Button variant="outline" onClick={() => { stopScanner(); onOpenChange(false); }} className={darkButton}>
              {tx("Escribir el código", "Type the code")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
