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
import { Mic, Send, Loader2, Sparkles, Check, X, Shield, Boxes, ArrowRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { eppKeys } from "@/hooks/useEPPData";
import { queryClaudeAssistant } from "@/services/claudeService";
import { addEPPItem, addEPPDelivery, adjustEPPStock } from "@/services/eppService";
import { createAndDispatchTransfer, getTransferByTrackingCode, processTransferReception } from "@/services/transferService";
import { checkRolePermission } from "@/services/permissionService";
import { useAuth } from "@/contexts/AuthContext";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface DeliveryDraft {
  employee_id?: string;
  employee_name?: string;
  epp_item_id?: string;
  epp_name?: string;
  quantity: number;
}

const EXECUTABLE_COMMANDS = [
  { group: "Entregas", label: "Entregar EPP", message: "Entregar EPP", icon: "📋" },
  { group: "Entregas", label: "Entregas pendientes de firma", message: "Entregas pendientes de firma", icon: "✍️" },
  { group: "Inventario", label: "Consultar stock", message: "¿Cuánto stock de EPP hay disponible?", icon: "📦" },
  { group: "Inventario", label: "Stock bajo", message: "Stock bajo", icon: "⚠️" },
  { group: "Inventario", label: "Crear EPP", message: "Crear EPP casco de seguridad stock 0", icon: "➕" },
  { group: "Inventario", label: "Ingreso de stock", message: "Ingreso de stock", icon: "📥" },
  { group: "Personas", label: "Ver operarios", message: "Lista de operarios", icon: "👷" },
  { group: "Personas", label: "Alta de operario", message: "Nuevo operario", icon: "👤" },
  { group: "Logística", label: "Sedes y depósitos", message: "¿Cuáles son las sedes y depósitos?", icon: "📍" },
  { group: "Logística", label: "Nueva sede", message: "Crear sede", icon: "🏢" },
  { group: "Logística", label: "Transferir stock", message: "Transferir stock", icon: "🚚" },
  { group: "Logística", label: "Transferencias", message: "Estado de transferencias", icon: "🔄" },
  { group: "Logística", label: "Recibir transferencia", message: "Recibir transferencia", icon: "📦" },
];

const COMMANDS_HELP =
  `👋 **Asistente de Operaciones**\n\nPodés dictar o tocar un comando. Todo lo que aparece acá se ejecuta de verdad:\n\n` +
  `* 📋 **Entregar EPP** — *"Entregar 2 guantes a Juan Pérez"*\n` +
  `* ✍️ **Pendientes de firma** — *"Entregas pendientes"*\n` +
  `* 📦 **Stock** — *"Stock de cascos"* / *"Stock bajo"*\n` +
  `* ➕ **Crear EPP** — *"Crear EPP casco 3M stock 20"*\n` +
  `* 📥 **Ingreso** — *"Ingreso de stock 50 cascos"*\n` +
  `* 👷 **Operarios** — *"Lista de operarios"* / *"Nuevo operario ... DNI ..."*\n` +
  `* 📍 **Sedes** — *"Cuáles son las sedes"* / *"Crear sede en Pilar"*\n` +
  `* 🚚 **Transferencias** — *"Transferir 5 cascos a Obra Norte"*\n\n` +
  `Si falta un dato, dictá el nombre o tocá un botón. En la confirmación dictá **sí** o **no**.`;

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

const normalizeSearch = (value: string) =>
  (value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

const SPOKEN_NUMBERS: Record<string, number> = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5,
  seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12,
};

const SPOKEN_ORDINALS: Record<string, number> = {
  primero: 1, primera: 1, segundo: 2, segunda: 2, tercero: 3, tercera: 3,
  cuarto: 4, cuarta: 4, quinto: 5, quinta: 5, sexto: 6, sexta: 6,
};

const extractSpokenQuantity = (normalized: string, fallback = 1) => {
  const digit = normalized.match(/\b(\d{1,4})\b/);
  if (digit) return parseInt(digit[1], 10);
  for (const [word, n] of Object.entries(SPOKEN_NUMBERS)) {
    if (new RegExp(`\\b${word}\\b`).test(normalized)) return n;
  }
  return fallback;
};

const extractSpokenIndex = (normalized: string) => {
  const opt = normalized.match(/(?:opcion|numero|nro|el|la)\s+(\d{1,2})\b/);
  if (opt) return parseInt(opt[1], 10) - 1;
  for (const [word, n] of Object.entries(SPOKEN_ORDINALS)) {
    if (normalized.includes(word)) return n - 1;
  }
  return -1;
};

const tokenDistance = (a: string, b: string) => {
  if (a === b) return 0;
  if (!a.length || !b.length) return 99;
  const m = a.length;
  const n = b.length;
  const row = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = i - 1;
    row[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = row[j];
      row[j] = a[i - 1] === b[j - 1] ? prev : Math.min(prev, row[j], row[j - 1]) + 1;
      prev = tmp;
    }
  }
  return row[n];
};

const findEmployeeMatch = (normalized: string, empList: any[]) => {
  const n = normalizeSearch(normalized);
  if (!n || !empList.length) return null;

  const idx = extractSpokenIndex(n);
  if (idx >= 0 && idx < empList.length) return empList[idx];

  let found = empList.find((emp) => n.includes(normalizeSearch(emp.name)));
  if (found) return found;

  let best: any = null;
  let bestScore = 0;
  for (const emp of empList) {
    const en = normalizeSearch(emp.name);
    if (en.includes(n) && n.length >= 3) return emp;
    const parts = en.split(" ").filter((p) => p.length > 2);
    if (parts.some((p) => n.includes(p))) return emp;
    const spoken = n.split(" ").filter((p) => p.length > 2);
    let score = 0;
    for (const s of spoken) {
      for (const p of parts) {
        if (s === p || s.includes(p) || p.includes(s)) score += 3;
        else if (Math.min(s.length, p.length) >= 4 && tokenDistance(s, p) <= 1) score += 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = emp;
    }
  }
  return bestScore >= 2 ? best : null;
};

const findEppMatches = (normalized: string, eppList: any[]) => {
  const n = normalizeSearch(normalized);
  const idx = extractSpokenIndex(n);
  if (idx >= 0 && idx < eppList.length) return [eppList[idx]];

  const exact = eppList.filter((item) => {
    const nItem = normalizeSearch(item.name);
    const nCat = normalizeSearch(item.category || "");
    return (nItem && n.includes(nItem)) || (nCat && nCat.length > 3 && n.includes(nCat));
  });
  if (exact.length) return exact;

  const keywords = [
    "guante", "guantes", "casco", "cascos", "bota", "botas", "borcegu",
    "antiparra", "lente", "anteojo", "arnes", "protector", "tapon", "copa",
    "barbijo", "mascara", "chaleco", "camisa", "pantalon",
  ];
  const matched: any[] = [];
  for (const kw of keywords) {
    if (!n.includes(kw)) continue;
    const hit = eppList.find((item) => {
      const itemNorm = normalizeSearch(item.name);
      const catNorm = normalizeSearch(item.category || "");
      return itemNorm.includes(kw) || catNorm.includes(kw);
    });
    if (hit && !matched.some((m) => m.id === hit.id)) matched.push(hit);
  }
  if (matched.length) return matched;

  for (const item of eppList) {
    const nItem = normalizeSearch(item.name);
    const tokens = nItem.split(" ").filter((t) => t.length > 3);
    if (tokens.some((t) => n.includes(t) || tokenDistance(n, t) <= 1)) return [item];
  }
  return [];
};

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
  const [deliveryDraft, setDeliveryDraft] = useState<DeliveryDraft | null>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, profile, isAdmin } = useAuth();
  const companyId = profile?.company_id;
  const canManageInventory = Boolean(
    companyId &&
    checkRolePermission(
      profile?.role || (isAdmin ? "admin" : undefined),
      "manage_inventario",
      companyId,
    )
  );

  // Context lists for client-side fallback parsing
  const [employees, setEmployees] = useState<any[]>([]);
  const [eppItems, setEppItems] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<any[]>([]);
  const [pendingDeliveries, setPendingDeliveries] = useState<any[]>([]);

  // Web Speech API Recognition Reference
  const recognitionRef = useRef<any>(null);
  const shouldKeepListeningRef = useRef(false);
  const transcriptBaseRef = useRef("");
  const handleSendRef = useRef<(text?: string) => void>(() => {});
  const autoSendTimerRef = useRef<number | null>(null);
  const userStoppedVoiceRef = useRef(false);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const loadContextData = async () => {
    try {
      if (!companyId) return;

      const [empRes, eppRes, locRes, trfRes, delRes] = await Promise.all([
        supabase.from("employees").select("id, name, dni_cuil, job_title").eq("company_id", companyId).eq("status", "activo"),
        (supabase as any).from("inventory_items").select("id, name, category, metadata").eq("company_id", companyId).eq("type", "epp").eq("status", "activo"),
        (supabase as any).from("locations").select("id, name, type, address, city, is_default, status").eq("company_id", companyId),
        (supabase as any).from("transfers").select("id, tracking_code, status, origin_location_id, destination_location_id, created_at").eq("company_id", companyId).order("created_at", { ascending: false }).limit(10),
        supabase.from("epp_deliveries").select("id, status, quantity, employee_id, epp_item_id, created_at").eq("company_id", companyId).eq("status", "pendiente").order("created_at", { ascending: false }).limit(20),
      ]);

      if (empRes.data) setEmployees(empRes.data);
      if (eppRes.data) {
        // inventory_items guarda atributos EPP en metadata; aplanamos para la UI
        const itemIds = eppRes.data.map((i: any) => i.id);
        const { data: stockRows } = itemIds.length
          ? await (supabase as any).from("location_stock").select("item_id, quantity").eq("company_id", companyId).in("item_id", itemIds)
          : { data: [] };
        const stockByItem = new Map<string, number>();
        (stockRows || []).forEach((r: any) => stockByItem.set(r.item_id, (stockByItem.get(r.item_id) || 0) + (r.quantity || 0)));
        setEppItems(eppRes.data.map((i: any) => {
          const m = i.metadata || {};
          return {
            id: i.id,
            name: i.name,
            category: i.category,
            stock: stockByItem.get(i.id) || 0,
            brand: m.brand ?? null,
            type_model: m.type_model ?? null,
          };
        }));
      }
      if (locRes.data) setLocations(locRes.data);
      if (trfRes.data) setTransfers(trfRes.data);
      if (delRes.data) setPendingDeliveries(delRes.data);
    } catch (e) {
      console.error("Error loading voice assistant context:", e);
    }
  };

  useEffect(() => {
    if (open) {
      loadContextData();
    }
  }, [open, companyId]);

  useEffect(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRecognition) {
      const rec = new SpeechRecognition();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = "es-AR";

      rec.onstart = () => {
        setIsRecording(true);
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
        const live = (transcriptBaseRef.current + interim).trim();
        setInput(live);

        if (finalChunk.trim().length >= 2) {
          if (autoSendTimerRef.current) window.clearTimeout(autoSendTimerRef.current);
          autoSendTimerRef.current = window.setTimeout(() => {
            const spoken = transcriptBaseRef.current.trim();
            if (spoken) handleSendRef.current(spoken);
          }, 850);
        }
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
  }, [companyId]);

  useEffect(() => {
    if (!open && recognitionRef.current) {
      shouldKeepListeningRef.current = false;
      if (autoSendTimerRef.current) {
        window.clearTimeout(autoSendTimerRef.current);
        autoSendTimerRef.current = null;
      }
      try {
        recognitionRef.current.stop();
      } catch (_) {}
      setIsRecording(false);
    }
  }, [open]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading, pendingAction, deliveryDraft]);

  useEffect(() => {
    if (open && inputRef.current) {
      inputRef.current.focus();
    }
  }, [open]);

  const parseCommandLocally = (
    text: string,
    empList: any[],
    eppList: any[],
    locList: any[],
    trfList: any[],
    companyId: string,
    supervisorId: string
  ): { success: boolean; response: string; pendingAction?: any; deliveryDraft?: DeliveryDraft | null } => {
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
        response: COMMANDS_HELP
      };
    }

    const isPendingDeliveriesQuery =
      normalized.includes("entregas pendientes") ||
      normalized.includes("pendiente de firma") ||
      normalized.includes("pendientes de firma") ||
      normalized.includes("sin firmar") ||
      normalized.includes("epp pendientes");

    if (isPendingDeliveriesQuery) {
      if (pendingDeliveries.length === 0) {
        return {
          success: true,
          response: "✅ **No hay entregas pendientes de firma.** Todas las entregas registradas ya están firmadas."
        };
      }
      const list = pendingDeliveries.slice(0, 12).map((d: any) => {
        const emp = empList.find((e: any) => e.id === d.employee_id);
        const item = eppList.find((i: any) => i.id === d.epp_item_id);
        return `* ✍️ **${d.quantity || 1}x ${item?.name || "EPP"}** → **${emp?.name || "Operario"}**`;
      }).join("\n");
      return {
        success: true,
        response: `✍️ **Entregas pendientes de firma (${pendingDeliveries.length}):**\n\n${list}\n\nPodés ir a **Operarios** para firmar, o registrar una nueva con *"Entregar EPP"*.`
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
      const quantity = extractSpokenQuantity(normalized, 1);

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
      const quantity = extractSpokenQuantity(normalized, 10);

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
      let stock = 0;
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

      let type_model = "";
      const modelMatch = text.match(/(?:modelo)\s+(.+?)(?=\s+(?:con\s+)?(?:stock|cantidad|unidades|marca)|$)/i);
      if (modelMatch?.[1]) type_model = modelMatch[1].trim();

      let name = "";
      const nameRegex = /(?:epp|elemento|nuevo epp|agregar epp|crear epp)\s+([a-zA-ZáéíóúÁÉÍÓÚñÑ0-9\s]+?)(?:\s+(?:con\s+)?stock|\s+marca|\s+modelo|\s+cantidad|\s+unidades|$)/i;
      const nameMatch = text.match(nameRegex);
      if (nameMatch && nameMatch[1]) {
        name = nameMatch[1].trim();
        name = name.charAt(0).toUpperCase() + name.slice(1);
      }

      if (name) {
        return {
          success: true,
          response: `📦 **Confirmar nuevo EPP en catálogo**\n\n¿Confirmás el registro de este elemento?\n\n* **Nombre:** ${name}\n* **Categoría:** ${category}\n* **Stock Inicial:** ${stock} unidades\n* **Marca:** ${brand || "No especificada"}\n* **Modelo:** ${type_model || "No especificado"}\n* **Certificación:** No especificada`,
          pendingAction: {
            type: "add_epp_item",
            args: { name, category, stock, brand, type_model }
          }
        };
      }
    }

    // QUICK EPP DELIVERY
    const isDeliveryIntent =
      normalized.includes("entregar") ||
      normalized.includes("entrega de epp") ||
      normalized.includes("entrega epp") ||
      normalized.includes("entregue") ||
      normalized.includes("dar epp") ||
      normalized.includes("darle epp") ||
      normalized.includes("entregado") ||
      normalized.includes("asignar epp") ||
      normalized.includes("asignar casco") ||
      normalized.includes("asignar guante");

    if (isDeliveryIntent) {
      const foundEmployee = findEmployeeMatch(normalized, empList);
      const foundEpps = findEppMatches(normalized, eppList);
      const foundEpp = foundEpps[0] || null;
      let quantity = 1;
      const numMatch = normalized.match(/\b\d+\b/);
      if (numMatch) quantity = parseInt(numMatch[0], 10);

      if (foundEmployee && foundEpp) {
        return {
          success: true,
          response: `📋 **Confirmar entrega de EPP**\n\n¿Confirmás registrar esta entrega?\n\n* **${quantity}x ${foundEpp.name}** para **${foundEmployee.name}**\n* Stock actual: ${foundEpp.stock ?? 0} un.\n\nQueda **pendiente de firma** del operario.`,
          pendingAction: {
            type: "quick_epp_delivery",
            args: {
              employee_id: foundEmployee.id,
              epp_item_ids: foundEpps.map((i: any) => i.id),
              quantities: foundEpps.map(() => quantity),
              notes: "Entregado por comando de voz/IA"
            }
          }
        };
      }

      const draft: DeliveryDraft = {
        employee_id: foundEmployee?.id,
        employee_name: foundEmployee?.name,
        epp_item_id: foundEpp?.id,
        epp_name: foundEpp?.name,
        quantity
      };

      if (!empList.length) {
        return {
          success: true,
          response: "📋 **Entregar EPP**\n\nNo hay operarios activos. Primero da de alta uno: *\"Nuevo operario Juan Pérez DNI 30123456\"*."
        };
      }

      if (!foundEmployee && !foundEpp) {
        return {
          success: true,
          response: "📋 **Entregar EPP**\n\nElegí el **operario** tocando un botón o escribiendo el nombre. Después elegís el EPP y la cantidad.",
          deliveryDraft: draft
        };
      }

      if (foundEmployee && !foundEpp) {
        return {
          success: true,
          response: `📋 **Entregar EPP a ${foundEmployee.name}**\n\nElegí el **elemento** tocando un botón o escribiendo el nombre (ej: casco, guantes).`,
          deliveryDraft: draft
        };
      }

      if (!foundEmployee && foundEpp) {
        return {
          success: true,
          response: `📋 **Entregar ${quantity}x ${foundEpp.name}**\n\n¿A qué **operario** se lo entregamos? Tocá un nombre o escribiló.`,
          deliveryDraft: draft
        };
      }
    }

    return {
      success: false,
      response: ""
    };
  };

  const buildDeliveryConfirmation = (draft: DeliveryDraft) => {
    if (!draft.employee_id || !draft.epp_item_id) return null;
    const item = eppItems.find((i) => i.id === draft.epp_item_id);
    return {
      response: `📋 **Confirmar entrega de EPP**\n\n¿Confirmás registrar esta entrega?\n\n* **${draft.quantity}x ${draft.epp_name}** para **${draft.employee_name}**\n* Stock actual: ${item?.stock ?? 0} un.\n\nQueda **pendiente de firma** del operario.`,
      pendingAction: {
        type: "quick_epp_delivery",
        args: {
          employee_id: draft.employee_id,
          epp_item_ids: [draft.epp_item_id],
          quantities: [draft.quantity],
          notes: "Entregado por comando de voz/IA"
        }
      }
    };
  };

  const applyDeliveryDraft = (patch: Partial<DeliveryDraft>) => {
    const next: DeliveryDraft = {
      quantity: deliveryDraft?.quantity || 1,
      ...deliveryDraft,
      ...patch,
    };
    const ready = buildDeliveryConfirmation(next);
    if (ready) {
      setDeliveryDraft(null);
      setPendingAction(ready.pendingAction);
      setMessages((msgs) => [...msgs, { role: "assistant", content: ready.response }]);
      return;
    }
    setDeliveryDraft(next);
    if (patch.employee_id && !next.epp_item_id) {
      setMessages((msgs) => [
        ...msgs,
        { role: "assistant", content: `📋 Operario: **${next.employee_name}**. Dictá el **EPP** (casco, guantes, botas…) o tocá un botón.` }
      ]);
    } else if (patch.epp_item_id && !next.employee_id) {
      setMessages((msgs) => [
        ...msgs,
        { role: "assistant", content: `📋 Ítem: **${next.quantity}x ${next.epp_name}**. Dictá el **nombre del operario** o tocá un botón.` }
      ]);
    }
  };

  const executePendingAction = async (actionToExecute?: { type: string; args: any }) => {
    const action = actionToExecute || pendingAction;
    if (!action) return;
    setIsLoading(true);
    try {
      if (!user) throw new Error("No se pudo identificar la sesión activa.");
      if (!companyId) throw new Error("No se pudo identificar tu empresa.");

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
        if (!canManageInventory) {
          throw new Error("No tenés permisos para catalogar elementos de inventario.");
        }
        const { name, category, stock, brand, type_model } = action.args;
        if (typeof name !== "string" || !name.trim()) {
          throw new Error("No pude identificar el nombre del EPP. Indicá qué elemento querés catalogar.");
        }
        const validCategories = [
          "cabeza", "manos", "pies", "ocular", "auditivo",
          "respiratorio", "altura", "cuerpo", "otro",
        ];
        const normalizedCategory = typeof category === "string" && validCategories.includes(category)
          ? category
          : "otro";
        const initialStock = stock === undefined ? 0 : Number(stock);
        if (!Number.isInteger(initialStock) || initialStock < 0 || initialStock > 1000000) {
          throw new Error("El stock inicial debe ser un número entero entre 0 y 1.000.000.");
        }

        const item = await addEPPItem(companyId, {
          name: name.trim().slice(0, 120),
          description: "Creado desde el asistente de operaciones",
          category: normalizedCategory,
          stock: initialStock,
          brand: typeof brand === "string" && brand.trim() ? brand.trim().slice(0, 100) : null,
          type_model: typeof type_model === "string" && type_model.trim() ? type_model.trim().slice(0, 100) : null,
          certified: null,
          certification_body: null,
          certification_number: null,
        });

        const categoryLabel: Record<string, string> = {
          cabeza: "Protección Craneana (Cascos)",
          manos: "Protección de Manos (Guantes)",
          pies: "Protección de Pies (Calzado)",
          ocular: "Protección Ocular (Anteojos)",
          auditivo: "Protección Auditiva (Tapones/Copas)",
          respiratorio: "Protección Respiratoria (Semimáscaras)",
          altura: "Trabajo en Altura (Arneses)",
          cuerpo: "Ropa de Trabajo / Cuerpo",
          otro: "Otros Elementos / Herramientas"
        };

        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `📦 **EPP catalogado con éxito**\n\nSe agregó **${item.name}** al inventario.\n\n* **Categoría:** ${categoryLabel[normalizedCategory]}\n* **Stock inicial:** ${initialStock} unidades\n* **Marca:** ${item.brand || "-"}\n* **Modelo:** ${item.type_model || "-"}\n* **Certificación:** No especificada`
          }
        ]);
      } else if (action.type === "quick_epp_delivery") {
        const { employee_id, epp_item_ids, quantities = [], notes } = action.args;
        const emp = employees.find((e) => e.id === employee_id);
        const results = [];

        for (let idx = 0; idx < epp_item_ids.length; idx++) {
          const eppId = epp_item_ids[idx];
          const qty = Number(quantities[idx]) || 1;
          const epp = eppItems.find((i) => i.id === eppId);

          try {
            await addEPPDelivery(companyId, {
              employee_id,
              epp_item_id: eppId,
              quantity: qty,
              delivery_date: new Date().toISOString().split("T")[0],
              supervisor_id: user.id,
              status: "pendiente",
              notes: notes || "Entregado por comando de voz/IA",
            });

            if (epp) {
              await adjustEPPStock(companyId, eppId, -qty);
            }

            results.push(`✅ **${qty}x ${epp?.name || "EPP"}** entregado a **${emp?.name || "operario"}** (pendiente de firma).`);
          } catch (err: any) {
            results.push(`❌ Error al registrar ${epp?.name || "EPP"}: ${err?.message || "Error"}`);
          }
        }

        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `📋 **Entrega registrada**\n\n${results.join("\n")}\n\nPara firmar, abrí [Operarios](/operarios) y tocá la entrega pendiente.`
          }
        ]);
        toast.success("Entrega de EPP registrada. Pendiente de firma.");
        setDeliveryDraft(null);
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

        // Ruta atómica: crea transferencia + ítems, descuenta stock de origen,
        // genera qr_token y registra movimientos en una sola transacción.
        const createdTransfer = await createAndDispatchTransfer({
          companyId,
          originLocationId: origin_location_id,
          destinationLocationId: destination_location_id,
          senderUserId: user.id,
          notes: notes || "Creada por Asistente de IA",
          dispatchImmediately: true,
          items: (items || []).map((it: any) => ({
            itemId: it.item_id,
            quantity: it.quantity || 1,
          })),
        });
        const trackingCode = createdTransfer.tracking_code;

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

        // Resolver la transferencia (por id o tracking_code/qr_token)
        let transfer = null;
        if (transfer_id) {
          const { data } = await (supabase as any)
            .from("transfers")
            .select("*")
            .eq("id", transfer_id)
            .maybeSingle();
          if (data) {
            const full = await getTransferByTrackingCode(data.tracking_code);
            transfer = full;
          }
        } else if (tracking_code) {
          transfer = await getTransferByTrackingCode(tracking_code);
        }
        if (!transfer) throw new Error("No se encontró la transferencia a recibir.");

        // Recepción conforme por defecto (cantidades = despachadas), vía RPC atómico
        const receivedItems = (transfer.items || []).map((it) => ({
          itemId: it.item_id,
          dispatchedQty: it.dispatched_qty,
          receivedQty: it.dispatched_qty,
        }));
        await processTransferReception({
          transferId: transfer.id,
          trackingCode: transfer.tracking_code,
          companyId: transfer.company_id,
          destinationLocationId: transfer.destination_location_id,
          receiverUserId: user.id,
          receivedItems,
          exceptions: [],
        });

        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: `📥 **Transferencia recibida con éxito**\n\nSe confirmó la llegada de **${transfer.tracking_code}** y se actualizó el stock.`
          }
        ]);
        window.dispatchEvent(new CustomEvent("transfers-changed"));
      } else if (action.type === "quick_stock_reception") {
        const { item_id, quantity = 1 } = action.args;
        const { data: epp } = await (supabase as any)
          .from("inventory_items")
          .select("id, name, metadata")
          .eq("id", item_id)
          .eq("type", "epp")
          .maybeSingle();
        if (epp) {
          await adjustEPPStock(companyId, item_id, Number(quantity));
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
      await queryClient.invalidateQueries({ queryKey: eppKeys.all });
      queryClient.invalidateQueries({ queryKey: ["locations"] });
      queryClient.invalidateQueries({ queryKey: ["transfers"] });
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      window.dispatchEvent(new CustomEvent("epp-data-changed"));
      await loadContextData();
      setPendingAction(null);
      setDeliveryDraft(null);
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

    if (autoSendTimerRef.current) {
      window.clearTimeout(autoSendTimerRef.current);
      autoSendTimerRef.current = null;
    }

    setInput("");
    transcriptBaseRef.current = "";

    const userMsg: Message = { role: "user", content: text };
    setMessages((prev) => [...prev, userMsg]);

    if (deliveryDraft && !pendingAction) {
      const normalized = normalizeSearch(text);
      const isCancel =
        normalized === "no" ||
        normalized.includes("cancelar") ||
        normalized.includes("cancela") ||
        normalized.includes("olvidate") ||
        normalized.includes("salir");
      if (isCancel) {
        setDeliveryDraft(null);
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: "❌ Entrega cancelada. Dictá otro comando cuando quieras." }
        ]);
        return;
      }

      const qty = extractSpokenQuantity(normalized, deliveryDraft.quantity);
      const qtyChanged = qty !== deliveryDraft.quantity;
      const emp = deliveryDraft.employee_id ? null : findEmployeeMatch(normalized, employees);
      const eppHits = deliveryDraft.epp_item_id ? [] : findEppMatches(normalized, eppItems);
      const epp = eppHits[0];

      if (emp || epp || qtyChanged) {
        applyDeliveryDraft({
          ...(emp ? { employee_id: emp.id, employee_name: emp.name } : {}),
          ...(epp ? { epp_item_id: epp.id, epp_name: epp.name } : {}),
          quantity: qty,
        });
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: deliveryDraft.employee_id
            ? `No reconocí el EPP. Dictá el nombre (casco, guantes…) o decí *opción 1*.`
            : `No reconocí al operario. Dictá el nombre o decí *el primero* / *opción 2*.`
        }
      ]);
      return;
    }

    if (pendingAction) {
      const normalized = text.toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, ""); // remove accents

      const isConfirm = normalized === "si" ||
                         normalized === "sí" ||
                         normalized === "ok" ||
                         normalized.includes("confirmar") ||
                         normalized.includes("confirmo") ||
                         normalized.includes("confirmado") ||
                         normalized.includes("dale") ||
                         normalized.includes("aceptar") ||
                         normalized.includes("guardar") ||
                         normalized.includes("aprobar") ||
                         normalized.includes("correcto") ||
                         normalized.includes("listo") ||
                         normalized.includes("afirmativo") ||
                         normalized.includes("registrar");
                         
      const isCancel = normalized === "no" || 
                        normalized.includes("cancelar") || 
                        normalized.includes("cancelá") || 
                        normalized.includes("rechazar") || 
                        normalized.includes("no quiero");

      if (isConfirm) {
        await executePendingAction();
      } else if (isCancel) {
        setPendingAction(null);
        setDeliveryDraft(null);
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: "❌ Operación cancelada. Dictá otro comando cuando quieras." }
        ]);
      } else {
        const warnText = "⚠️ Tenés una acción pendiente. Dictá **sí** para confirmar o **no** para cancelar.";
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
      const currentCompanyId = companyId || "";
      const supervisorId = user?.id || "";

      // 1. FAST LOCAL ENGINE (< 5ms)
      const localResult = parseCommandLocally(
        text,
        employees,
        eppItems,
        locations,
        transfers,
        currentCompanyId,
        supervisorId
      );

      if (localResult.success) {
        setMessages((prev) => [...prev, { role: "assistant", content: localResult.response }]);
        if (localResult.deliveryDraft) {
          setDeliveryDraft(localResult.deliveryDraft);
          setPendingAction(null);
        } else if (!localResult.pendingAction) {
          setDeliveryDraft(null);
        }
        if (localResult.pendingAction) {
          if (localResult.pendingAction.type === "add_epp_item" && !canManageInventory) {
            setMessages((prev) => [
              ...prev,
              { role: "assistant", content: "No tenés permisos para catalogar elementos de inventario." },
            ]);
          } else {
            setPendingAction(localResult.pendingAction);
            setDeliveryDraft(null);
          }
        }
        setIsLoading(false);
        return;
      }

      const aiResponse = await queryClaudeAssistant(text, messages);
      if (aiResponse.pendingAction?.type === "add_epp_item" && !canManageInventory) {
        setMessages((prev) => [
          ...prev,
          { role: "assistant", content: "No tenés permisos para catalogar elementos de inventario." },
        ]);
        return;
      }

      if (aiResponse.pendingAction) setPendingAction(aiResponse.pendingAction);
      setMessages((prev) => [...prev, { role: "assistant", content: aiResponse.text }]);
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

  handleSendRef.current = (spoken?: string) => {
    void handleSend(spoken);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const startListening = () => {
    if (!recognitionRef.current) return;
    userStoppedVoiceRef.current = false;
    shouldKeepListeningRef.current = true;
    try {
      recognitionRef.current.start();
    } catch (_) {
      /* already started */
    }
  };

  const stopListening = (submitPending = false) => {
    userStoppedVoiceRef.current = true;
    shouldKeepListeningRef.current = false;
    if (autoSendTimerRef.current) {
      window.clearTimeout(autoSendTimerRef.current);
      autoSendTimerRef.current = null;
    }
    try {
      recognitionRef.current?.stop();
    } catch (_) {}
    setIsRecording(false);
    const leftover = transcriptBaseRef.current.trim();
    if (submitPending && leftover) {
      void handleSend(leftover);
    }
  };

  useEffect(() => {
    if (!open || userStoppedVoiceRef.current) return;
    if ((deliveryDraft || pendingAction) && recognitionRef.current) {
      startListening();
    }
  }, [open, deliveryDraft, pendingAction]);

  const handleVoiceToggle = () => {
    if (!recognitionRef.current) {
      toast.error("Tu navegador no admite dictado por voz. Usá Chrome o Edge, o escribí el pedido.");
      return;
    }

    if (isRecording) {
      stopListening(true);
    } else {
      transcriptBaseRef.current = input;
      startListening();
      toast.info(
        deliveryDraft
          ? (deliveryDraft.employee_id ? "Escuchando el EPP… dictá el elemento." : "Escuchando… dictá el nombre del operario.")
          : pendingAction
            ? "Escuchando… dictá sí para confirmar o no para cancelar."
            : "Escuchando. Dictá el comando: por ejemplo, entregar dos cascos a Juan."
      );
    }
  };

  const DeliveryPicker = () => {
    if (!deliveryDraft || pendingAction) return null;
    const showEmployees = !deliveryDraft.employee_id;
    const showItems = Boolean(deliveryDraft.employee_id) && !deliveryDraft.epp_item_id;
    const showQty = Boolean(deliveryDraft.employee_id && deliveryDraft.epp_item_id);

    return (
      <div className="mt-1 space-y-2">
        {showEmployees && (
          <div className="flex flex-wrap gap-1.5">
            {employees.slice(0, 12).map((emp) => (
              <button
                key={emp.id}
                type="button"
                onClick={() => applyDeliveryDraft({ employee_id: emp.id, employee_name: emp.name })}
                className="text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-emerald-500/50 hover:text-white"
              >
                👷 {emp.name}
              </button>
            ))}
          </div>
        )}
        {showItems && (
          <div className="flex flex-wrap gap-1.5">
            {eppItems.slice(0, 12).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => applyDeliveryDraft({ epp_item_id: item.id, epp_name: item.name })}
                className="text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-emerald-500/50 hover:text-white"
              >
                {item.name} ({item.stock ?? 0})
              </button>
            ))}
          </div>
        )}
        {showQty && (
          <div className="flex flex-wrap gap-1.5">
            {[1, 2, 3, 5, 10].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => applyDeliveryDraft({ quantity: n })}
                className="text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:border-emerald-500/50"
              >
                {n} un.
              </button>
            ))}
          </div>
        )}
      </div>
    );
  };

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
        className="fixed bottom-6 right-6 h-14 w-14 rounded-full shadow-lg z-50 bg-primary hover:bg-primary/90 text-primary-foreground border border-border hover:scale-105 transition-all group"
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
              <div className="w-9 h-9 rounded-xl bg-emerald-900/20 border border-emerald-700/30 flex items-center justify-center text-emerald-400">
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
                    setDeliveryDraft(null);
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
                  <div className="h-14 w-14 bg-slate-900 border border-slate-800 rounded-2xl flex items-center justify-center mx-auto text-emerald-400">
                    <Boxes className="w-7 h-7 text-emerald-400" />
                  </div>
                  <h3 className="font-bold text-white text-base">¡Hola! ¿Qué necesitás gestionar hoy?</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Dictá o tocá un comando. El paso a paso de entrega también se completa por voz: operario → EPP → “sí”.
                  </p>
                </div>

                <div className="space-y-3 pt-1">
                  {["Entregas", "Inventario", "Personas", "Logística"].map((group) => (
                    <div key={group} className="space-y-1.5">
                      <p className="text-[10px] font-mono font-bold text-slate-500 uppercase tracking-wider px-0.5">
                        {group}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {EXECUTABLE_COMMANDS.filter((q) => q.group === group).map((q) => (
                          <button
                            key={q.label}
                            className="text-left text-xs bg-slate-900/80 hover:bg-slate-850 border border-slate-800 hover:border-emerald-500/40 text-slate-300 hover:text-white rounded-xl px-3 py-2.5 transition-all flex items-center justify-between group shadow-sm"
                            onClick={() => handleSend(q.message)}
                          >
                            <span className="font-medium">{q.icon} {q.label}</span>
                            <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0 ml-1.5" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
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
                          ? "bg-emerald-700 text-white rounded-br-xs shadow-sm font-medium"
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

                {deliveryDraft && !pendingAction && !isLoading && (
                  <div className="p-3 bg-slate-900 border border-emerald-700/30 rounded-2xl space-y-2">
                    <p className="text-[11px] font-bold text-emerald-400">
                      {deliveryDraft.employee_id
                        ? `Operario: ${deliveryDraft.employee_name} — dictá el EPP o tocá uno`
                        : "Dictá el nombre del operario o tocá un botón"}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      También sirve: “el primero”, “opción 2”, “dos unidades”.
                    </p>
                    <DeliveryPicker />
                    <button
                      type="button"
                      className="text-[11px] text-slate-500 hover:text-slate-300"
                      onClick={() => setDeliveryDraft(null)}
                    >
                      Cancelar entrega
                    </button>
                  </div>
                )}

                {/* Pending Action Card */}
                {pendingAction && !isLoading && (
                  <div className="p-4 bg-slate-900 border border-emerald-700/40 rounded-2xl space-y-3 shadow-md">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                      <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Confirmación de Acción en Obra</span>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed font-medium">
                      Dictá <strong>sí</strong> / <strong>confirmar</strong> para guardar, o <strong>no</strong> para cancelar.
                    </p>

                    <div className="flex gap-2 pt-1">
                      <Button
                        onClick={() => executePendingAction()}
                        className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs py-2 rounded-xl border-0 h-9 shadow-md shadow-emerald-600/20 flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>{pendingAction.type === "quick_epp_delivery" ? "Registrar entrega" : "Sí, confirmar y registrar"}</span>
                      </Button>
                      <Button
                        onClick={() => {
                          setPendingAction(null);
                          setDeliveryDraft(null);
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
                  <span>
                    {deliveryDraft
                      ? (deliveryDraft.employee_id ? "Dictá el EPP… (casco, guantes, opción 1)" : "Dictá el operario… (nombre o el primero)")
                      : pendingAction
                        ? "Dictá sí para confirmar o no para cancelar"
                        : "Escuchando… dictá el comando y esperá un segundo"}
                  </span>
                </span>
                <span className="text-[10px] font-mono text-rose-400">El micrófono envía solo al terminar la frase</span>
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
                placeholder={
                  isRecording
                    ? (deliveryDraft
                      ? (deliveryDraft.employee_id ? "Dictá el EPP…" : "Dictá el operario…")
                      : pendingAction
                        ? "Dictá sí o no…"
                        : "Dictando… hablá ahora")
                    : "Ej: Entregar dos guantes a Juan Pérez"
                }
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
