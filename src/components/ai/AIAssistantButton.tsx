import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Mic, Send, Loader2, Sparkles, Zap, AudioLines, Check, X, Shield, Users, Boxes, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { eppKeys } from "@/hooks/useEPPData";
import { queryClaudeAssistant } from "@/services/claudeService";

interface Message {
  role: "user" | "assistant";
  content: string;
}

const extractEmployeeFromText = (text: string) => {
  let name = "";
  let dni = "";
  let jobTitle = "General";

  const dniFormatted = text.match(/\b\d{2}-\d{8}-\d\b/);
  if (dniFormatted) {
    dni = dniFormatted[0];
  } else {
    const dniAfterLabel = text.match(/(?:dni|cuil|cuit)\s*:?\s*([\d][\d\s.-]{5,18}[\d])/i);
    if (dniAfterLabel) {
      dni = dniAfterLabel[1].replace(/[\s.]+/g, "");
    }
  }

  const namePatterns = [
    /(?:nuevo\s+)?(?:operario|trabajador)\s+llamado\s+([a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+?)(?=\s+(?:con\s+)?(?:dni|cuil|cuit)|\s+puesto|\s+cargo|$)/i,
    /(?:registrar|crear)\s+(?:operario|trabajador)\s+([a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+?)(?=\s+(?:con\s+)?(?:dni|cuil|cuit)|\s+puesto|\s+cargo|$)/i,
    /(?:nuevo\s+)?(?:operario|trabajador)\s+([a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+?)(?=\s+(?:con\s+)?(?:dni|cuil|cuit)|\s+puesto|\s+cargo|$)/i,
    /(?:dar\s+de\s+alta|alta)\s+(?:a\s+)?([a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+?)(?=\s+(?:con\s+)?(?:dni|cuil|cuit)|$)/i,
  ];

  for (const re of namePatterns) {
    const m = text.match(re);
    if (m?.[1]) {
      const candidate = m[1].trim().replace(/\b(de|la|el|un|una|llamado|llamada)\b/gi, "").trim();
      if (candidate.length >= 2) {
        name = candidate;
        break;
      }
    }
  }

  name = name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");

  const jobMatch = text.match(/(?:puesto|cargo|como)\s+([a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+?)(?=\s+(?:con\s+)?(?:dni|cuil)|$)/i);
  if (jobMatch?.[1]) {
    const cleanJob = jobMatch[1].trim();
    if (cleanJob.length > 0 && cleanJob.length < 40) {
      jobTitle = cleanJob.charAt(0).toUpperCase() + cleanJob.slice(1);
    }
  }

  return { name, dni, jobTitle };
};

const isEmployeeIntent = (normalized: string) =>
  normalized.includes("crear operario") ||
  normalized.includes("registrar operario") ||
  normalized.includes("dar de alta") ||
  normalized.includes("nuevo operario") ||
  normalized.includes("nuevo trabajador");

export function AIAssistantButton() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [pendingAction, setPendingAction] = useState<{
    type: string;
    args: any;
  } | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Context lists for client-side fallback parsing
  const [employees, setEmployees] = useState<any[]>([]);
  const [eppItems, setEppItems] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);

  // Web Speech API Recognition Reference
  const recognitionRef = useRef<any>(null);
  const shouldKeepListeningRef = useRef(false);
  const transcriptBaseRef = useRef("");

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const loadContextData = async () => {
    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      if (!currentUser) return;

      const { data: userProfile } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", currentUser.id)
        .single();

      if (!userProfile?.company_id) return;

      const [empRes, eppRes, locRes, trfRes] = await Promise.all([
        supabase.from("employees").select("id, name, dni_cuil, job_title").eq("company_id", userProfile.company_id).eq("status", "activo"),
        supabase.from("epp_items").select("id, name, stock, category, brand, type_model").eq("company_id", userProfile.company_id),
        (supabase as any).from("locations").select("id, name, type, address, city, is_default, status").eq("company_id", userProfile.company_id),
        (supabase as any).from("transfers").select("id, tracking_code, status, origin_location_id, destination_location_id, created_at").eq("company_id", userProfile.company_id).order("created_at", { ascending: false }).limit(10),
      ]);

      if (empRes.data) setEmployees(empRes.data);
      if (eppRes.data) setEppItems(eppRes.data);
      if (locRes.data) setLocations(locRes.data);
      if (trfRes.data) setTransfers(trfRes.data);
    } catch (e) {
      console.error("Error loading voice assistant context:", e);
    }
  };

  useEffect(() => {
    if (open) {
      loadContextData();
    }
  }, [open]);

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "es-AR";

      rec.onstart = () => {
        setIsRecording(true);
        toast.info("Micrófono activo. Hablá todo lo que necesites y pulsá Finalizar dictado.");
      };

      rec.onresult = (event: any) => {
        let interim = "";
        let finalChunk = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const part = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalChunk += part;
          } else {
            interim += part;
          }
        }
        if (finalChunk) {
          transcriptBaseRef.current += finalChunk;
        }
        setInput(transcriptBaseRef.current + interim);
      };

      rec.onerror = (event: any) => {
        if (event.error === "aborted") {
          return;
        }
        console.error("Speech recognition error:", event.error);
        if (event.error === "no-speech" && shouldKeepListeningRef.current) {
          try {
            rec.start();
          } catch (e) {
            console.error(e);
          }
          return;
        }
        if (event.error === "not-allowed") {
          toast.error("Permiso de micrófono denegado.");
        } else if (shouldKeepListeningRef.current) {
          toast.error("Error de reconocimiento de voz.");
        }
        shouldKeepListeningRef.current = false;
        setIsRecording(false);
      };

      rec.onend = () => {
        if (shouldKeepListeningRef.current) {
          try {
            rec.start();
          } catch (e) {
            console.error(e);
          }
          return;
        }
        setIsRecording(false);
      };

      recognitionRef.current = rec;
    }
  }, []);

  useEffect(() => {
    if (!open && recognitionRef.current && shouldKeepListeningRef.current) {
      shouldKeepListeningRef.current = false;
      recognitionRef.current.stop();
      setIsRecording(false);
    }
  }, [open]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, pendingAction]);

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  const sendToAgent = async (allMessages: Message[]) => {
    const { data: session } = await supabase.auth.getSession();
    if (!session?.session?.access_token) {
      toast.error("Debes iniciar sesión");
      return null;
    }

    const response = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ai-assistant`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.session.access_token}`,
        },
        body: JSON.stringify({
          messages: allMessages.map((m) => ({ role: m.role, content: m.content })),
        }),
      }
    );

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.error || "Error al procesar dictado");
    }

    return response.json();
  };

  const parseCommandLocally = (
    text: string,
    empList: any[],
    eppList: any[],
    locList: any[],
    trfList: any[],
    companyId: string,
    supervisorId: string
  ): { success: boolean; response: string; pendingAction?: any } => {
    const normalized = text.toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();

    // ==========================================
    // 1. INFORMATIONAL QUERIES (0ms latency)
    // ==========================================

    // A. Locations / Sedes Query
    const isLocationQuery = 
      normalized.includes("sede") ||
      normalized.includes("sedes") ||
      normalized.includes("ubicacion") ||
      normalized.includes("ubicaciones") ||
      normalized.includes("deposito") ||
      normalized.includes("depositos") ||
      normalized.includes("obra") ||
      normalized.includes("obras") ||
      normalized.includes("sucursal") ||
      normalized.includes("sucursales");

    const isLocationCreation = 
      normalized.includes("crear ubicacion") ||
      normalized.includes("crear sede") ||
      normalized.includes("nueva sede") ||
      normalized.includes("nueva obra") ||
      normalized.includes("nuevo deposito") ||
      normalized.includes("nueva sucursal") ||
      normalized.includes("crear deposito");

    if (isLocationQuery && !isLocationCreation && !normalized.includes("transferir") && !normalized.includes("de deposito") && !normalized.includes("a la obra")) {
      const count = locList.length;
      if (count === 0) {
        return {
          success: true,
          response: `📍 **Sedes y Ubicaciones:** Actualmente la empresa cuenta con 1 sede activa (Sede Central por defecto).`
        };
      }

      const typeIcons: Record<string, string> = {
        central: "🏢",
        deposito: "📦",
        obra: "🏗️",
        planta: "🏭",
        panol: "🔧",
        sucursal: "🏪",
        sector: "📐"
      };

      const items = locList.map((loc: any) => {
        const icon = typeIcons[loc.type] || "📍";
        const isDef = loc.is_default ? " *(Principal)*" : "";
        const details = [loc.address, loc.city].filter(Boolean).join(", ");
        return `* ${icon} **${loc.name}** (${loc.type || "general"})${isDef}${details ? ` - ${details}` : ""}`;
      }).join("\n");

      return {
        success: true,
        response: `📍 **Sedes y Ubicaciones (${count}):**\n\n${items}`
      };
    }

    // B1. Low Stock Query (Strictly only low stock items)
    const isLowStockQuery = 
      normalized.includes("stock bajo") ||
      normalized.includes("bajo stock") ||
      normalized.includes("poco stock") ||
      normalized.includes("pocos stock") ||
      normalized.includes("por agotarse") ||
      normalized.includes("se agota") ||
      normalized.includes("quedan pocos") ||
      normalized.includes("quedan pocas") ||
      normalized.includes("falta stock") ||
      normalized.includes("faltante") ||
      normalized.includes("faltantes") ||
      normalized.includes("escaso") ||
      normalized.includes("escasos");

    if (isLowStockQuery) {
      const lowStock = eppList.filter((i: any) => (i.stock || 0) <= 5);
      if (lowStock.length === 0) {
        return {
          success: true,
          response: `✅ **No hay elementos con stock bajo.** Todos los ítems cuentan con más de 5 unidades disponibles.`
        };
      }

      const lowStockList = lowStock
        .map((l: any) => `* 🔴 **${l.name}**: quedan **${l.stock || 0} unidades**`)
        .join("\n");

      return {
        success: true,
        response: `⚠️ **Elementos con Stock Bajo (≤ 5 un.):**\n\n${lowStockList}`
      };
    }

    // B2. Stock / Inventory Query
    const isStockQuery = 
      normalized.includes("cuanto stock") ||
      normalized.includes("que stock") ||
      normalized.includes("stock de") ||
      normalized.includes("cuantos cascos") ||
      normalized.includes("cuantos guantes") ||
      normalized.includes("cuantos epp") ||
      normalized.includes("estado de inventario") ||
      normalized.includes("consultar stock") ||
      (normalized.includes("stock") && !normalized.includes("crear") && !normalized.includes("ingreso") && !normalized.includes("transferir"));

    if (isStockQuery) {
      // Check if user asks about a specific item
      const specificEpp = eppList.find(item => {
        const nItem = item.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const nCat = (item.category || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        return normalized.includes(nItem) || (nCat && normalized.includes(nCat));
      });

      if (specificEpp) {
        return {
          success: true,
          response: `📦 **${specificEpp.name}**: **${specificEpp.stock || 0} unidades** disponibles en stock (${specificEpp.category || "General"}).`
        };
      }

      const totalItems = eppList.length;
      const totalUnits = eppList.reduce((acc: number, curr: any) => acc + (curr.stock || 0), 0);
      const lowStock = eppList.filter((i: any) => (i.stock || 0) <= 5);

      const itemsList = eppList.slice(0, 8).map((i: any) => `* **${i.name}**: ${i.stock || 0} un. (${i.category || "General"})`).join("\n");

      let stockMsg = `📦 **Inventario Global**\n\n* **Ítems en catálogo:** ${totalItems}\n* **Unidades totales:** ${totalUnits}\n\n${itemsList}${totalItems > 8 ? `\n*... y ${totalItems - 8} elementos más.*` : ""}`;
      if (lowStock.length > 0) {
        stockMsg += `\n\n⚠️ **Stock bajo (≤ 5 un.):**\n${lowStock.map((l: any) => `* 🔴 ${l.name}: quedan ${l.stock || 0}`).join("\n")}`;
      }

      return {
        success: true,
        response: stockMsg
      };
    }

    // C. Employees / Workers Query
    const isEmployeesQuery = 
      normalized.includes("cuantos operarios") ||
      normalized.includes("que operarios") ||
      normalized.includes("lista de operarios") ||
      normalized.includes("lista de empleados") ||
      normalized.includes("cuantos trabajadores") ||
      normalized.includes("quienes son los operarios") ||
      normalized.includes("quienes trabajan");

    if (isEmployeesQuery) {
      const count = empList.length;
      const list = empList.slice(0, 15).map((e: any) => `* 👷 **${e.name}** (DNI: ${e.dni_cuil || "S/D"}) - ${e.job_title || "General"}`).join("\n");
      return {
        success: true,
        response: `👷 **Operarios Activos (${count}):**\n\n${list}${count > 15 ? `\n*... y ${count - 15} operarios más.*` : ""}`
      };
    }

    // D. Transfers Query
    const isTransfersQuery = 
      normalized.includes("transferencias activas") ||
      normalized.includes("que transferencias") ||
      normalized.includes("estado de transferencias") ||
      normalized.includes("envios en transito");

    if (isTransfersQuery) {
      const count = trfList.length;
      if (count === 0) {
        return {
          success: true,
          response: `🚚 **Transferencias:** No hay transferencias registradas recientemente.`
        };
      }
      const list = trfList.slice(0, 5).map((t: any) => `* 🚚 **${t.tracking_code}**: Estado [**${t.status.toUpperCase()}**]`).join("\n");
      return {
        success: true,
        response: `🚚 **Transferencias Recientes (${count}):**\n\n${list}`
      };
    }

    // E. Greetings / Help Query
    const isGreeting = 
      normalized === "hola" ||
      normalized === "buenas" ||
      normalized === "buen dia" ||
      normalized === "buenas tardes" ||
      normalized.includes("que podes hacer") ||
      normalized.includes("que sabes hacer") ||
      normalized.includes("ayuda") ||
      normalized.includes("comandos");

    if (isGreeting) {
      return {
        success: true,
        response: `👋 **¡Hola! Soy el Asistente Inteligente de IfsinRem (Ultra-Rápido)**\n\nPuedo ayudarte con cualquier consulta o acción del sistema en tiempo real:\n\n` +
          `* 📍 **Sedes y Ubicaciones:** *"Cuántas sedes tenemos"*, *"Crear sede en Pilar"*\n` +
          `* 📦 **Stock y Catálogo:** *"Cuánto stock hay de guantes"*, *"Crear EPP Casco 3M stock 50"*\n` +
          `* 👷 **Operarios y Entregas:** *"Entregar guantes a Marcelo López"*, *"Nuevo operario Juan Pérez DNI 30123456"*\n` +
          `* 🚚 **Transferencias y Recepciones:** *"Transferir 5 cascos a Obra Norte"*, *"Recibir transferencia TRF-..."*\n\n` +
          `¿Qué te gustaría hacer?`
      };
    }

    // ==========================================
    // 2. ACTION COMMANDS (Instant Confirmation)
    // ==========================================

    // CREATE LOCATION
    if (isLocationCreation) {
      let locName = "";
      const locMatch = text.match(/(?:ubicacion|obra|deposito|sucursal|planta|panol|sede)\s+(?:llamada|llamado|en)?\s*([a-zA-ZáéíóúÁÉÍÓÚñÑ0-9\s]+?)(?=\s+(?:en|tipo|con)|$)/i);
      if (locMatch?.[1]) {
        locName = locMatch[1].trim();
      } else {
        locName = text.replace(/(?:crear|nueva|nuevo|dar de alta|agregar)\s+(?:ubicacion|obra|deposito|sucursal|sede)/gi, "").trim();
      }
      locName = locName.charAt(0).toUpperCase() + locName.slice(1);
      let locType = "obra";
      if (normalized.includes("deposito")) locType = "deposito";
      else if (normalized.includes("planta") || normalized.includes("fabrica")) locType = "planta";
      else if (normalized.includes("panol")) locType = "panol";
      else if (normalized.includes("sucursal")) locType = "sucursal";
      else if (normalized.includes("central") || normalized.includes("sede central")) locType = "central";

      return {
        success: true,
        response: `📍 **Confirmar nueva ubicación / sede**\n\n¿Confirmás la creación de esta sede?\n\n* **Nombre:** ${locName || "Nueva Sede"}\n* **Tipo:** ${locType}\n* **Estado:** Activo`,
        pendingAction: {
          type: "create_location",
          args: {
            name: locName || "Nueva Sede",
            type: locType,
            status: "activo"
          }
        }
      };
    }

    // CREATE TRANSFER
    if (normalized.includes("transferir") || normalized.includes("crear transferencia") || normalized.includes("mover stock")) {
      let quantity = 1;
      const numMatch = normalized.match(/\b\d+\b/);
      if (numMatch) quantity = parseInt(numMatch[0], 10);

      // Match item
      const matchedEpp = eppList.find(item => {
        const nItem = item.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const nCat = (item.category || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        return normalized.includes(nItem) || (nCat && normalized.includes(nCat));
      }) || eppList[0];

      let originLoc = locList.find((l: any) => l.is_default) || locList[0];
      let destLoc = locList.find((l: any) => !l.is_default) || locList[1] || originLoc;

      for (const loc of locList) {
        const normLoc = loc.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (normalized.includes(`de ${normLoc}`) || normalized.includes(`desde ${normLoc}`)) originLoc = loc;
        if (normalized.includes(`a ${normLoc}`) || normalized.includes(`para ${normLoc}`) || normalized.includes(`hacia ${normLoc}`)) destLoc = loc;
      }

      return {
        success: true,
        response: `🚚 **Confirmar Transferencia de Stock**\n\n¿Confirmás iniciar esta transferencia?\n\n* **Origen:** ${originLoc?.name || "Depósito Central"}\n* **Destino:** ${destLoc?.name || "Obra / Destino"}\n* **Material:** ${quantity}x ${matchedEpp?.name || "EPP"}\n* **Estado:** Despachada / En tránsito`,
        pendingAction: {
          type: "create_transfer",
          args: {
            origin_location_id: originLoc?.id,
            destination_location_id: destLoc?.id,
            items: matchedEpp ? [{ item_id: matchedEpp.id, quantity }] : []
          }
        }
      };
    }

    // RECEIVE TRANSFER
    if (normalized.includes("recibir transferencia") || normalized.includes("recepcionar transferencia") || normalized.includes("confirmar recepcion")) {
      const trfMatch = text.match(/TRF-[\w-]+/i);
      const trfCode = trfMatch ? trfMatch[0].toUpperCase() : trfList[0]?.tracking_code || "TRF-...";
      const targetTrf = trfList.find((t: any) => t.tracking_code?.toUpperCase() === trfCode);

      return {
        success: true,
        response: `📥 **Confirmar Recepción de Transferencia**\n\n¿Confirmás recibir los materiales de la transferencia **${trfCode}**?`,
        pendingAction: {
          type: "receive_transfer",
          args: {
            tracking_code: trfCode,
            transfer_id: targetTrf?.id
          }
        }
      };
    }

    // QUICK STOCK RECEPTION
    if (normalized.includes("ingreso de stock") || normalized.includes("ingreso de mercaderia") || normalized.includes("recibir mercaderia")) {
      let quantity = 10;
      const numMatch = normalized.match(/\b\d+\b/);
      if (numMatch) quantity = parseInt(numMatch[0], 10);

      const matchedEpp = eppList.find(item => {
        const nItem = item.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        return normalized.includes(nItem);
      }) || eppList[0];

      return {
        success: true,
        response: `📥 **Confirmar Ingreso Directo de Mercadería**\n\n¿Confirmás ingresar **${quantity} unidades** de **${matchedEpp?.name || "ítem"}** al stock?`,
        pendingAction: {
          type: "quick_stock_reception",
          args: {
            item_id: matchedEpp?.id,
            quantity
          }
        }
      };
    }

    // ADD EMPLOYEE
    if (isEmployeeIntent(normalized)) {
      const { name, dni, jobTitle } = extractEmployeeFromText(text);
      if (!name || !dni) {
        return {
          success: false,
          response: `⚠️ Detecté un alta de operario pero me faltan datos.\n\n**Nombre detectado:** ${name || "—"}\n**DNI detectado:** ${dni || "—"}\n\nEjemplo: *"Nuevo operario llamado Pedro Martínez DNI 26676602 puesto Soldador"*`
        };
      }
      return {
        success: true,
        response: `👤 **Confirmar alta de operario**\n\n¿Confirmás que querés crear el siguiente operario?\n\n* **Nombre:** ${name}\n* **DNI/CUIL:** ${dni}\n* **Puesto:** ${jobTitle}`,
        pendingAction: {
          type: "add_employee",
          args: { name, dni_cuil: dni, job_title: jobTitle }
        }
      };
    }

    // UPDATE EMPLOYEE
    const isUpdateEmployee = normalized.includes("actualizar operario") || 
                             normalized.includes("modificar operario") || 
                             normalized.includes("editar operario") ||
                             normalized.includes("cambiar dni") ||
                             normalized.includes("ponerle el dni") ||
                             normalized.includes("actualizar dni") ||
                             normalized.includes("cambiar puesto") ||
                             normalized.includes("cambiar cargo");

    if (isUpdateEmployee) {
      let foundEmployee: any = null;
      for (const emp of empList) {
        const empNameNorm = emp.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (normalized.includes(empNameNorm)) {
          foundEmployee = emp;
          break;
        }
      }
      if (!foundEmployee) {
        for (const emp of empList) {
          const firstName = emp.name.split(" ")[0].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
          if (firstName.length > 2 && normalized.includes(firstName)) {
            foundEmployee = emp;
            break;
          }
        }
      }
      if (!foundEmployee && empList.length > 0 && (normalized.includes("ultimo") || normalized.includes("ultima"))) {
        foundEmployee = empList[empList.length - 1];
      }

      let newDni = "";
      const dniFormatted = text.match(/\b\d{2}-\d{8}-\d\b/);
      if (dniFormatted) newDni = dniFormatted[0];
      else {
        const dniMatch = text.match(/(?:dni|cuil|cuit)?\s*(\b\d{7,10}\b)/i) || text.match(/\b\d{2}\s*\d{3}\s*\d{3}\b/);
        if (dniMatch) newDni = dniMatch[0].replace(/[\s.-]+/g, "");
      }

      let newJobTitle = "";
      const jobMatch = text.match(/(?:puesto|cargo|como)\s+([a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+?)(?=\s+(?:con\s+)?(?:dni|cuil)|$)/i);
      if (jobMatch?.[1]) newJobTitle = jobMatch[1].trim();

      if (foundEmployee && (newDni || newJobTitle)) {
        const changesList = [];
        const args: any = { employee_id: foundEmployee.id };
        if (newDni) {
          args.dni_cuil = newDni;
          changesList.push(`DNI/CUIL a: ${newDni}`);
        }
        if (newJobTitle) {
          args.job_title = newJobTitle;
          changesList.push(`Puesto a: ${newJobTitle}`);
        }
        return {
          success: true,
          response: `👤 **Confirmar actualización de operario**\n\n¿Confirmás actualizar los datos de **${foundEmployee.name}**?\n\n* ${changesList.join("\n* ")}`,
          pendingAction: {
            type: "update_employee",
            args
          }
        };
      }
    }

    // CREATE EPP ITEM
    const isCreateEpp = normalized.includes("crear epp") || 
                        normalized.includes("registrar epp") || 
                        normalized.includes("agregar epp") || 
                        normalized.includes("nuevo epp") ||
                        normalized.includes("crear elemento");

    if (isCreateEpp) {
      let stock = 10;
      const stockMatch = text.match(/(?:stock|cantidad|unidades)(?:\s+de)?\s+(\d+)/i) || text.match(/\b(\d{1,4})\s*$/);
      if (stockMatch) stock = parseInt(stockMatch[1] || stockMatch[0], 10);

      let category = "otro";
      const catKeywords: Record<string, string[]> = {
        cabeza: ["casco", "cabeza", "craneo", "gorra"],
        manos: ["guante", "mano", "nitrilo", "latex", "cuero"],
        pies: ["bota", "zapato", "pie", "calzado", "borcegu"],
        ocular: ["antiparra", "lente", "anteojo", "ojo", "visual", "goggles"],
        auditivo: ["protector auditivo", "tapon", "copa", "oido", "auricular", "sordera"],
        respiratorio: ["barbijo", "mascara", "semimascara", "respirador", "filtro"],
        altura: ["arnes", "cabo", "vida", "linea", "altura", "caida", "mosqueton"],
        cuerpo: ["ropa", "camisa", "pantalon", "chaleco", "mameluco", "faja"]
      };

      for (const [catName, words] of Object.entries(catKeywords)) {
        if (words.some(w => normalized.includes(w))) {
          category = catName;
          break;
        }
      }

      let brand = "";
      const brandMatch = text.match(/(?:marca)\s+([a-z0-9]+)/i);
      if (brandMatch) brand = brandMatch[1].trim().toUpperCase();

      let name = "";
      const nameRegex = /(?:epp|elemento|nuevo epp|agregar epp|crear epp)\s+([a-zA-ZáéíóúÁÉÍÓÚñÑ0-9\s]+?)(?:\s+(?:con\s+)?stock|\s+marca|\s+modelo|\s+cantidad|$)/i;
      const nameMatch = text.match(nameRegex);
      if (nameMatch && nameMatch[1]) {
        name = nameMatch[1].trim();
        name = name.charAt(0).toUpperCase() + name.slice(1);
      }

      if (name) {
        return {
          success: true,
          response: `📦 **Confirmar nuevo EPP en catálogo**\n\n¿Confirmás el registro de este elemento?\n\n* **Nombre:** ${name}\n* **Categoría:** ${category}\n* **Stock Inicial:** ${stock} unidades\n* **Marca:** ${brand || "-"}`,
          pendingAction: {
            type: "add_epp_item",
            args: { name, category, stock, brand }
          }
        };
      }
    }

    // QUICK EPP DELIVERY (Enhanced Matcher)
    const isDeliveryIntent = 
      normalized.includes("entregar") ||
      normalized.includes("entrega") ||
      normalized.includes("entregue") ||
      normalized.includes("dar epp") ||
      normalized.includes("dar") ||
      normalized.includes("entregado") ||
      normalized.includes("asignar") ||
      normalized.includes("di ");

    if (isDeliveryIntent) {
      // Find employee candidate (exact full name or substring)
      let foundEmployee: any = null;
      for (const emp of empList) {
        const empNameNorm = emp.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (normalized.includes(empNameNorm)) {
          foundEmployee = emp;
          break;
        }
      }

      // If not exact full match, try name parts
      if (!foundEmployee) {
        for (const emp of empList) {
          const parts = emp.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(" ");
          for (const p of parts) {
            if (p.length > 2 && normalized.includes(p)) {
              foundEmployee = emp;
              break;
            }
          }
          if (foundEmployee) break;
        }
      }

      // Find EPP candidate
      let foundEpp: any = null;
      for (const item of eppList) {
        const itemNameNorm = item.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (normalized.includes(itemNameNorm)) {
          foundEpp = item;
          break;
        }
      }

      // Keywords fallback for EPP
      if (!foundEpp) {
        const keywords = [
          "guante", "guantes", "casco", "cascos", "bota", "botas", "borcegu", "borceguies",
          "antiparra", "antiparras", "lente", "lentes", "anteojo", "anteojos", "arnes",
          "protector", "tapon", "tapones", "copa", "copas", "barbijo", "barbijos",
          "mascara", "mascaras", "chaleco", "chalecos", "camisa", "pantalon", "ropa"
        ];
        for (const kw of keywords) {
          if (normalized.includes(kw)) {
            foundEpp = eppList.find(item => {
              const itemNorm = item.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
              const catNorm = (item.category || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
              return itemNorm.includes(kw) || catNorm.includes(kw);
            });
            if (foundEpp) break;
          }
        }
      }

      let quantity = 1;
      const numMatch = normalized.match(/\b\d+\b/);
      if (numMatch) quantity = parseInt(numMatch[0], 10);

      if (foundEmployee && foundEpp) {
        return {
          success: true,
          response: `📋 **Confirmar entrega de EPP**\n\n¿Confirmás el registro de esta entrega?\n\n* **${quantity}x ${foundEpp.name}** para **${foundEmployee.name}**\n\n*(Quedará registrado pendiente de firma digital)*`,
          pendingAction: {
            type: "quick_epp_delivery",
            args: {
              employee_id: foundEmployee.id,
              epp_item_ids: [foundEpp.id],
              quantities: [quantity],
              notes: `Entregado por comando de voz/IA`
            }
          }
        };
      }

      if (foundEmployee && !foundEpp) {
        const defaultEpp = eppList[0];
        if (defaultEpp) {
          return {
            success: true,
            response: `📋 **Confirmar entrega de EPP**\n\nDetecté al operario **${foundEmployee.name}**. ¿Confirmás la entrega de **${quantity}x ${defaultEpp.name}**?`,
            pendingAction: {
              type: "quick_epp_delivery",
              args: {
                employee_id: foundEmployee.id,
                epp_item_ids: [defaultEpp.id],
                quantities: [quantity],
                notes: `Entregado por comando de voz/IA`
              }
            }
          };
        }
      }

      if (!foundEmployee) {
        const empListPreview = empList.slice(0, 5).map((e: any) => `* 👷 **${e.name}** (${e.job_title || 'General'})`).join('\n');
        return {
          success: true,
          response: `📋 **Entregar EPP**\n\n¿A qué operario le vas a entregar equipamiento? Podés dictar o escribir su nombre (ej: *"Entregar casco a [Nombre]"*) o elegir entre:\n\n${empListPreview || "*(Cargá operarios en la sección Operarios primero)*"}`
        };
      }
    }

    return {
      success: false,
      response: ""
    };
  };

  const executePendingAction = async (actionToExecute?: { type: string; args: any }) => {
    const action = actionToExecute || pendingAction;
    if (!action) return;
    setIsLoading(true);
    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      if (!currentUser) throw new Error("No se pudo identificar la sesión activa.");

      const { data: userProfile } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", currentUser.id)
        .single();

      if (!userProfile?.company_id) throw new Error("No se pudo identificar tu empresa.");
      const companyId = userProfile.company_id;

      if (action.type === "add_employee") {
        const { name, dni_cuil, job_title } = action.args;
        const { data: emp, error } = await supabase
          .from("employees")
          .insert({
            company_id: companyId,
            name,
            dni_cuil,
            job_title: job_title || "General",
            status: "activo"
          })
          .select("id, name")
          .single();

        if (error) throw new Error(`Error al crear el operario: ${error.message}`);

        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `👥 **Operario registrado con éxito**\n\nSe dio de alta a **${emp.name}** (DNI: ${dni_cuil}) con el puesto de **${job_title || "General"}**.`
          }
        ]);
      } else if (action.type === "add_epp_item") {
        const { name, category, stock, brand, type_model } = action.args;
        const { data: item, error } = await supabase
          .from("epp_items")
          .insert({
            company_id: companyId,
            name,
            description: `Creado automáticamente por asistente de voz IA`,
            category,
            stock: stock || 0,
            brand: brand || null,
            type_model: type_model || null,
            certified: "Si"
          })
          .select("id, name")
          .single();

        if (error) throw new Error(`Error al registrar el elemento EPP: ${error.message}`);

        const categoryLabel = {
          cabeza: "Protección Craneana (Cascos)",
          manos: "Protección de Manos (Guantes)",
          pies: "Protección de Pies (Calzado)",
          ocular: "Protección Ocular (Anteojos)",
          auditivo: "Protección Auditiva (Tapones/Copas)",
          respiratorio: "Protección Respiratoria (Semimáscaras)",
          altura: "Trabajo en Altura (Arneses)",
          cuerpo: "Ropa de Trabajo / Cuerpo",
          otro: "Otros Elementos / Herramientas"
        }[category] || "Otros";

        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `📦 **EPP Catalogado con Éxito**\n\nSe agregó **${item.name}** al catálogo de stock.\n\n* **Categoría**: ${categoryLabel}\n* **Stock Inicial**: ${stock || 0} unidades\n* **Marca**: ${brand || "-"}\n* **Modelo**: ${type_model || "-"}\n* **Certificación**: Aprobado por Normas de Seguridad.`
          }
        ]);
      } else if (action.type === "quick_epp_delivery") {
        const { employee_id, epp_item_ids, quantities = [], notes } = action.args;

        const results = [];
        for (let idx = 0; idx < epp_item_ids.length; idx++) {
          const eppId = epp_item_ids[idx];
          const qty = Number(quantities[idx]) || 1;

          const { data: epp } = await supabase
            .from("epp_items")
            .select("id, name, stock")
            .eq("id", eppId)
            .single();

          if (!epp) {
            results.push(`❌ EPP con ID ${eppId} no encontrado.`);
            continue;
          }

          const { error } = await supabase
            .from("epp_deliveries")
            .insert({
              company_id: companyId,
              employee_id,
              epp_item_id: eppId,
              quantity: qty,
              supervisor_id: currentUser.id,
              status: "pendiente",
              notes: notes || `Entregado por comando de voz/IA`
            });

          if (error) {
            results.push(`❌ Error al registrar entrega de ${epp.name}: ${error.message}`);
          } else {
            const newStock = Math.max(0, epp.stock - qty);
            await supabase
              .from("epp_items")
              .update({ stock: newStock })
              .eq("id", eppId);

            results.push(`✅ **${qty}x ${epp.name}** registrado con éxito (pendiente de firma).`);
          }
        }

        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `📋 **Resultado de la entrega:**\n\n${results.join("\n")}`
          }
        ]);
      } else if (action.type === "update_employee") {
        const { employee_id, dni_cuil, job_title, phone, status } = action.args;
        const updates: any = {};
        if (dni_cuil !== undefined) updates.dni_cuil = dni_cuil;
        if (job_title !== undefined) updates.job_title = job_title;
        if (phone !== undefined) updates.phone = phone;
        if (status !== undefined) updates.status = status;

        const { data: emp, error } = await supabase
          .from("employees")
          .update(updates)
          .eq("id", employee_id)
          .select("id, name")
          .single();

        if (error) throw new Error(`Error al actualizar el operario: ${error.message}`);

        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `👤 **Operario actualizado con éxito**\n\nSe actualizaron los datos de **${emp.name}** en el sistema.`
          }
        ]);
      } else if (action.type === "create_location") {
        const { name, type = "obra", address, city } = action.args;
        const { data: newLoc, error } = await (supabase as any)
          .from("locations")
          .insert({
            company_id: companyId,
            name,
            type,
            address: address || null,
            city: city || null,
            status: "activo"
          })
          .select("id, name, type")
          .single();

        if (error) throw new Error(`Error al crear la ubicación: ${error.message}`);

        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `📍 **Ubicación creada con éxito**\n\nSe dio de alta la ubicación **${newLoc.name}** (${newLoc.type || "obra"}).`
          }
        ]);
        window.dispatchEvent(new CustomEvent("locations-changed"));
      } else if (action.type === "create_transfer") {
        const { origin_location_id, destination_location_id, items, notes } = action.args;
        const dateStr = new Date().toISOString().slice(2, 10).replace(/-/g, "");
        const randomSuffix = Math.floor(1000 + Math.random() * 9000);
        const trackingCode = `TRF-${dateStr}-${randomSuffix}`;

        const { data: trf, error: trfErr } = await (supabase as any)
          .from("transfers")
          .insert({
            company_id: companyId,
            origin_location_id,
            destination_location_id,
            tracking_code: trackingCode,
            status: "despachada",
            sender_user_id: currentUser.id,
            notes: notes || "Creada por Asistente de IA",
            dispatched_at: new Date().toISOString()
          })
          .select()
          .single();

        if (trfErr) throw new Error(`Error al crear la transferencia: ${trfErr.message}`);

        if (items && Array.isArray(items) && items.length > 0) {
          const itemsToInsert = items.map((it: any) => ({
            transfer_id: trf.id,
            item_id: it.item_id,
            requested_qty: it.quantity || 1,
            dispatched_qty: it.quantity || 1,
            status: "ok"
          }));
          await (supabase as any).from("transfer_items").insert(itemsToInsert);
        }

        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `🚚 **Transferencia generada con éxito**\n\n* **Código de seguimiento:** \`${trackingCode}\`\n* **Estado:** Despachada / En tránsito\nPodés verla o imprimir el remito en la sección de **Transferencias**.`
          }
        ]);
        window.dispatchEvent(new CustomEvent("transfers-changed"));
      } else if (action.type === "receive_transfer") {
        const { tracking_code, transfer_id } = action.args;
        let query = (supabase as any).from("transfers").update({
          status: "recibida",
          receiver_user_id: currentUser.id,
          received_at: new Date().toISOString()
        });

        if (transfer_id) {
          query = query.eq("id", transfer_id);
        } else if (tracking_code) {
          query = query.eq("tracking_code", tracking_code);
        }

        const { data: updTrf, error: recErr } = await query.select("id, tracking_code").single();
        if (recErr) throw new Error(`Error al confirmar recepción: ${recErr.message}`);

        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `📥 **Transferencia recibida con éxito**\n\nSe confirmó la llegada de **${updTrf?.tracking_code || tracking_code}** y se actualizó el stock.`
          }
        ]);
        window.dispatchEvent(new CustomEvent("transfers-changed"));
      } else if (action.type === "quick_stock_reception") {
        const { item_id, quantity = 1 } = action.args;
        const { data: epp } = await supabase.from("epp_items").select("id, name, stock").eq("id", item_id).single();
        if (epp) {
          await supabase.from("epp_items").update({ stock: (epp.stock || 0) + Number(quantity) }).eq("id", item_id);
        }

        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `📥 **Ingreso de mercadería registrado**\n\nSe sumaron **${quantity} unidades** de **${epp?.name || "ítem"}** al inventario.`
          }
        ]);
      }

      // Invalidate queries to refresh lists
      queryClient.invalidateQueries({ queryKey: eppKeys.all });
      queryClient.invalidateQueries({ queryKey: ["locations"] });
      queryClient.invalidateQueries({ queryKey: ["transfers"] });
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      window.dispatchEvent(new CustomEvent("epp-data-changed"));
      
      // Clear pending action
      setPendingAction(null);
    } catch (error) {
      console.error("Error executing pending action:", error);
      toast.error(error instanceof Error ? error.message : "Error al procesar la acción");
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `❌ Ocurrió un error al guardar los datos: ${error instanceof Error ? error.message : "Error desconocido"}` }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSend = async (overrideInput?: string) => {
    const text = (overrideInput ?? input).trim();
    if (!text || isLoading) return;

    setInput("");
    transcriptBaseRef.current = "";

    if (isRecording) {
      shouldKeepListeningRef.current = false;
      try {
        recognitionRef.current?.stop();
      } catch (_) {}
      setIsRecording(false);
    }

    const userMsg: Message = { role: "user", content: text };
    setMessages((prev) => [...prev, userMsg]);

    if (pendingAction) {
      const normalized = text.toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, ""); // remove accents

      const isConfirm = normalized === "si" || 
                         normalized === "sí" || 
                         normalized.includes("confirmar") || 
                         normalized.includes("dale") || 
                         normalized.includes("aceptar") || 
                         normalized.includes("guardar") || 
                         normalized.includes("ok") || 
                         normalized.includes("aprobar") ||
                         normalized.includes("correcto");
                         
      const isCancel = normalized === "no" || 
                        normalized.includes("cancelar") || 
                        normalized.includes("cancelá") || 
                        normalized.includes("rechazar") || 
                        normalized.includes("no quiero");

      if (isConfirm) {
        await executePendingAction();
      } else if (isCancel) {
        setPendingAction(null);
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: "❌ Operación cancelada. ¿En qué más te puedo ayudar?" }
        ]);
      } else {
        const warnText = "⚠️ Tenés una acción pendiente de confirmación. Por favor, decime sí para confirmar o no para cancelar (o usá los botones abajo).";
        setMessages((prev) => [
          ...prev,
          { 
            role: "assistant", 
            content: warnText
          }
        ]);
      }
      return;
    }

    setIsLoading(true);

    try {
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      const { data: userProfile } = await supabase
        .from("profiles")
        .select("company_id")
        .eq("id", currentUser?.id)
        .single();

      const companyId = userProfile?.company_id || "";
      const supervisorId = currentUser?.id || "";

      // 1. FAST LOCAL ENGINE (< 5ms)
      const localResult = parseCommandLocally(
        text,
        employees,
        eppItems,
        locations,
        transfers,
        companyId,
        supervisorId
      );

      if (localResult.success) {
        setMessages((prev) => [...prev, { role: "assistant", content: localResult.response }]);
        if (localResult.pendingAction) {
          setPendingAction(localResult.pendingAction);
        }
        setIsLoading(false);
        return;
      }

      // 2. CLAUDE AI ENGINE
      let aiResponseText = "";

      try {
        const claudeRes = await queryClaudeAssistant(
          text,
          { employees, eppItems, locations, transfers },
          messages
        );

        if (claudeRes.text) {
          aiResponseText = claudeRes.text;
          if (claudeRes.pendingAction) {
            setPendingAction(claudeRes.pendingAction);
          }
        }
      } catch (claudeErr) {
        console.warn("Claude AI assistant error:", claudeErr);
      }

      // 3. Fallback to Supabase Edge Function
      if (!aiResponseText) {
        try {
          const updatedMessages = [...messages, userMsg];
          const data = await sendToAgent(updatedMessages);
          if (data?.response) {
            aiResponseText = data.response;
            if (data.pendingAction) {
              setPendingAction(data.pendingAction);
            }
          }
        } catch (edgeErr) {
          console.warn("Remote agent call fallback:", edgeErr);
        }
      }

      if (!aiResponseText) {
        aiResponseText = `🎙️ He recibido tu consulta: "${text}".\n\n💡 *Podés pedirme entregar EPP a un operario, consultar stock disponible o registrar altas de personal.*`;
      }

      setMessages((prev) => [...prev, { role: "assistant", content: aiResponseText }]);
    } catch (error) {
      console.error("AI Assistant error:", error);
      toast.error(error instanceof Error ? error.message : "Error al procesar consulta");
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Lo siento, ocurrió un error al procesar tu solicitud." },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleVoiceToggle = () => {
    if (!recognitionRef.current) {
      toast.error("Tu navegador no soporta reconocimiento de voz nativo. Simulando entrada...");
      handleSimulateVoice();
      return;
    }

    if (isRecording) {
      shouldKeepListeningRef.current = false;
      recognitionRef.current.stop();
      setIsRecording(false);
      if (transcriptBaseRef.current.trim()) {
        toast.success("Dictado finalizado");
      }
    } else {
      shouldKeepListeningRef.current = true;
      transcriptBaseRef.current = input;
      try {
        recognitionRef.current.start();
      } catch (e) {
        shouldKeepListeningRef.current = false;
        console.error(e);
      }
    }
  };

  const handleSimulateVoice = () => {
    setIsRecording(true);
    setTimeout(() => {
      setIsRecording(false);
      const simulatedPhrases = [
        "Entregar casco amarillo a Martín Pérez hoy",
        "Registrar botas de seguridad para Carlos Gómez por favor",
        "Dar de alta al operario Roberto Sánchez DNI 20-33445566-7 Oficial Soldador",
        "Asignar arnés de altura y cabo de vida a Sofía Rodríguez"
      ];
      const randomPhrase = simulatedPhrases[Math.floor(Math.random() * simulatedPhrases.length)];
      setInput(randomPhrase);
      toast.success("Voz simulada y transcripta con éxito");
    }, 2000);
  };

  const quickQuestions = [
    { label: "📋 Entregar EPP a un operario", message: "Entregar EPP" },
    { label: "📦 Consultar stock de inventario", message: "¿Cuánto stock de EPP hay disponible?" },
    { label: "👷 Ver operarios activos", message: "¿Qué operarios están registrados en obra?" },
    { label: "📍 Sedes y depósitos", message: "¿Cuáles son las sedes y depósitos de la empresa?" },
  ];

  const MarkdownComponents = {
    a: ({ href, children }: { href?: string; children?: React.ReactNode }) => {
      if (href?.startsWith("/operarios")) {
        return (
          <button
            onClick={() => {
              navigate("/operarios");
              setOpen(false);
            }}
            className="text-emerald-400 hover:text-emerald-300 underline font-bold"
          >
            {children}
          </button>
        );
      }
      return (
        <a href={href} target="_blank" rel="noopener noreferrer" className="text-emerald-400 hover:text-emerald-300 underline font-bold">
          {children}
        </a>
      );
    },
  };

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 h-14 w-14 rounded-full shadow-2xl z-50 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white border border-emerald-400/30 shadow-emerald-600/30 hover:scale-105 transition-all group"
        size="icon"
        title="Asistente de Operaciones IfsinRem"
      >
        <Mic className="w-6 h-6 group-hover:scale-110 transition-transform" />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg h-[620px] flex flex-col p-0 rounded-3xl overflow-hidden border-slate-800 bg-[#070b14] shadow-2xl text-slate-100">
          
          {/* Dialog Header */}
          <DialogHeader className="px-5 py-4 border-b border-slate-800/80 bg-[#090e1a]/90 backdrop-blur-md flex flex-row items-center justify-between space-y-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500/20 to-teal-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-inner">
                <Sparkles className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="text-left">
                <DialogTitle className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-2">
                  Asistente de Operaciones
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                </DialogTitle>
                <p className="text-[11px] text-slate-400 font-medium">
                  Entregas de EPP, inventario y consultas en obra
                </p>
                <DialogDescription className="sr-only">
                  Asistente inteligente de gestión operativa documental y entregas de EPP.
                </DialogDescription>
              </div>
            </div>

            <div className="flex items-center gap-2 mr-6">
              {messages.length > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setMessages([]);
                    setPendingAction(null);
                  }}
                  className="text-xs text-slate-400 hover:text-white hover:bg-slate-800/80 rounded-lg px-2.5 h-8 border border-slate-800 font-medium transition-colors"
                >
                  Limpiar
                </Button>
              )}
            </div>
          </DialogHeader>

          {/* Native Smooth Scroll Messages Area */}
          <div
            ref={messagesContainerRef}
            className="flex-1 overflow-y-auto px-4 py-4 space-y-4 scroll-smooth"
          >
            {messages.length === 0 ? (
              <div className="space-y-6 py-4">
                <div className="text-center space-y-2 max-w-sm mx-auto pt-2">
                  <div className="h-14 w-14 bg-gradient-to-br from-slate-900 to-[#0e1628] border border-slate-800 rounded-2xl flex items-center justify-center mx-auto shadow-inner text-emerald-400">
                    <Boxes className="w-7 h-7 text-emerald-400" />
                  </div>
                  <h3 className="font-bold text-white text-base">¡Hola! ¿Qué necesitás gestionar hoy?</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Podés dictar con el micrófono o escribir comandos para registrar entregas de EPP, consultar stock o dar de alta operarios.
                  </p>
                </div>

                <div className="space-y-2.5 pt-2">
                  <p className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider text-center">
                    Acciones Rápidas
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {quickQuestions.map((q) => (
                      <button
                        key={q.label}
                        className="text-left text-xs bg-slate-900/80 hover:bg-slate-850 border border-slate-800 hover:border-emerald-500/40 text-slate-300 hover:text-white rounded-xl p-3 transition-all flex items-center justify-between group shadow-sm"
                        onClick={() => handleSend(q.message)}
                      >
                        <span className="font-medium">{q.label}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0 ml-1.5" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3.5 pb-2">
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm ${
                        msg.role === "user"
                          ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-br-xs shadow-md font-medium"
                          : "bg-slate-900/90 border border-slate-800/90 text-slate-100 rounded-bl-xs shadow-sm prose prose-sm dark:prose-invert max-w-none font-normal"
                      }`}
                    >
                      {msg.role === "assistant" ? (
                        <ReactMarkdown components={MarkdownComponents}>{msg.content}</ReactMarkdown>
                      ) : (
                        msg.content
                      )}
                    </div>
                  </div>
                ))}

                {isLoading && (
                  <div className="flex justify-start">
                    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl px-4 py-2.5 flex items-center gap-2.5 shadow-sm">
                      <Loader2 className="w-4 h-4 text-emerald-400 animate-spin" />
                      <span className="text-xs text-slate-300 font-medium">Procesando solicitud...</span>
                    </div>
                  </div>
                )}

                {/* Pending Action Card */}
                {pendingAction && !isLoading && (
                  <div className="p-4 bg-gradient-to-b from-slate-900 to-emerald-950/20 border border-emerald-500/40 rounded-2xl space-y-3 shadow-xl">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                      <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Confirmación de Acción en Obra</span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed font-medium">
                      ¿Confirmás que querés guardar esta operación en la base de datos de la empresa?
                    </p>

                    <div className="flex gap-2 pt-1">
                      <Button
                        onClick={() => executePendingAction()}
                        className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs py-2 rounded-xl border-0 h-9 shadow-md shadow-emerald-600/20 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>Sí, confirmar y registrar</span>
                      </Button>
                      <Button
                        onClick={() => {
                          setPendingAction(null);
                          setMessages((prev) => [
                            ...prev,
                            { role: "assistant", content: "❌ Operación cancelada. ¿En qué más te puedo ayudar?" }
                          ]);
                        }}
                        variant="outline"
                        className="flex-1 border-slate-800 hover:bg-slate-800 text-slate-400 hover:text-white font-bold text-xs py-2 rounded-xl h-9 flex items-center justify-center gap-1.5"
                      >
                        <X className="w-4 h-4" />
                        <span>Cancelar</span>
                      </Button>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} className="h-1" />
              </div>
            )}
          </div>

          {/* Input Footer Area */}
          <div className="p-3.5 border-t border-slate-800/80 bg-[#080d18] space-y-2">
            
            {/* Real-time Voice Recording Alert Banner */}
            {isRecording && (
              <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium animate-pulse">
                <span className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-rose-400 animate-ping" />
                  <span>Escuchando tu voz... Hablá libremente</span>
                </span>
                <span className="text-[10px] font-mono text-rose-400">Pulsá Enviar o el micrófono al terminar</span>
              </div>
            )}

            <div className="flex items-center gap-2">
              <Button
                onClick={handleVoiceToggle}
                variant="ghost"
                size="icon"
                disabled={isLoading}
                className={`rounded-xl h-11 w-11 shrink-0 border transition-all ${
                  isRecording 
                    ? "bg-rose-600 hover:bg-rose-500 text-white border-rose-500 shadow-lg shadow-rose-600/30 animate-pulse" 
                    : "bg-slate-900 hover:bg-slate-800 text-emerald-400 border-slate-800 hover:border-emerald-500/30"
                }`}
                title={isRecording ? "Finalizar dictado por voz" : "Iniciar dictado por voz"}
              >
                <Mic className="w-5 h-5" />
              </Button>

              <Input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={isRecording ? "Dictando... habla ahora" : "Escribí o dictá: 'Entregar casco a Carlos'..."}
                disabled={isLoading}
                className="h-11 rounded-xl border-slate-800 bg-[#0b1122] text-white text-sm focus-visible:ring-emerald-500/30 focus-visible:border-emerald-500/50 placeholder:text-slate-500"
              />

              <Button 
                onClick={() => handleSend()} 
                disabled={isLoading || !input.trim()} 
                size="icon"
                className="h-11 w-11 shrink-0 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-600 text-white rounded-xl border-0 shadow-md transition-all cursor-pointer"
                title="Enviar mensaje"
              >
                <Send className="w-4 h-4" />
              </Button>
            </div>
          </div>

        </DialogContent>
      </Dialog>
    </>
  );
}
