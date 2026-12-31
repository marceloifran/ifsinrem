// @ts-nocheck
declare const Deno: any;

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const VALID_EPP_CATEGORIES = [
  "cabeza",
  "manos",
  "pies",
  "ocular",
  "auditivo",
  "respiratorio",
  "altura",
  "cuerpo",
  "otro",
];

function normalizeText(raw: string): string {
  return (raw || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function normalizeEppCategory(raw: string): string {
  const n = normalizeText(raw);
  if (n.includes("cabeza") || n.includes("casco") || n.includes("crane")) return "cabeza";
  if (n.includes("mano") || n.includes("guante")) return "manos";
  if (n.includes("pie") || n.includes("bota") || n.includes("calzado") || n.includes("zapato")) return "pies";
  if (n.includes("visual") || n.includes("ocular") || n.includes("lente") || n.includes("antiparra") || n.includes("anteojo")) return "ocular";
  if (n.includes("auditiv") || n.includes("oido") || n.includes("tapon") || n.includes("auricular") || n.includes("copa")) return "auditivo";
  if (n.includes("respirat") || n.includes("barbijo") || n.includes("mascara") || n.includes("respirador")) return "respiratorio";
  if (n.includes("arnes") || n.includes("altura") || n.includes("cabo") || n.includes("vida")) return "altura";
  if (n.includes("cuerpo") || n.includes("ropa") || n.includes("camisa") || n.includes("pantalon") || n.includes("chaleco") || n.includes("mameluco")) return "cuerpo";
  if (VALID_EPP_CATEGORIES.includes(n)) return n;
  return "otro";
}

function extractNumber(text: string, defaultVal = 1): number {
  const match = text.match(/\b(\d{1,4})\b/);
  return match ? parseInt(match[1], 10) : defaultVal;
}

function isEppCreationRequest(normalizedPrompt: string): boolean {
  const hasCreationVerb = /\b(crear|creame|registrar|registra|agregar|agrega|agregame|cargar|catalogar|incorporar|anadir|anadime|ingresar|dar de alta)\b/.test(normalizedPrompt);
  const hasEquipmentName = /\b(epp|elemento|articulo|producto|casco|guantes?|botas?|calzado|anteojos|lentes|antiparras?|arnes|respirador|barbijo|chaleco|mameluco|tapones?)\b/.test(normalizedPrompt);
  return (hasCreationVerb && hasEquipmentName) || /\b(nuevo|nueva)\s+(?:epp|casco|guantes?|botas?|arnes)\b/.test(normalizedPrompt);
}

function createEppActionResponse(userPrompt: string): Response {
  const prefixPattern = /^\s*(?:(?:por favor|quiero|necesito|me gustaria)\s+)*(?:crear|creame|registrar|registra|agregar|agregame|cargar|catalogar|incorporar|dar de alta|nuevo|nueva|añadir|anadir)\s+(?:(?:un|una|el|la|nuevo|nueva)\s+)*(?:(?:epp|elemento(?:\s+de\s+proteccion)?|articulo|producto)(?:\s+(?:(?:llamado|llamada|denominado)\s+)?)?)?/i;
  const brand = userPrompt.match(/\bmarca\s+(.+?)(?=\s+(?:modelo|stock|cantidad|unidades|con\s+stock)\b|$)/i)?.[1]?.trim().replace(/\s+y$/i, "").replace(/[.,;:]+$/, "") || "";
  const typeModel = userPrompt.match(/\bmodelo\s+(.+?)(?=\s+(?:marca|stock|cantidad|unidades|con\s+stock)\b|$)/i)?.[1]?.trim().replace(/\s+y$/i, "").replace(/[.,;:]+$/, "") || "";
  const stockMatch = userPrompt.match(/(?:stock|cantidad|unidades)(?:\s+inicial(?:es)?)?\s*(?:(?:de|:|=)\s*)?(\d{1,7})/i)
    || userPrompt.match(/\b(\d{1,7})\s+unidades?\b/i);
  const stock = stockMatch ? Number(stockMatch[1]) : 0;

  const name = userPrompt
    .replace(prefixPattern, "")
    .replace(/^[\s:,-]+/, "")
    .replace(/\bmarca\s+.+?(?=\s+(?:modelo|stock|cantidad|unidades)\b|$)/i, "")
    .replace(/\bmodelo\s+.+?(?=\s+(?:marca|stock|cantidad|unidades)\b|$)/i, "")
    .replace(/\b(?:con\s+)?(?:stock|cantidad|unidades)(?:\s+inicial(?:es)?)?\s*(?:(?:de|:|=)\s*)?\d{1,7}\b/ig, "")
    .replace(/\b\d{1,7}\s+unidades?\b/ig, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.,;:]+$/, "");

  if (!name) {
    return new Response(
      JSON.stringify({ response: "Decime qué elemento querés agregar. Por ejemplo: “Crear EPP casco 3M, marca 3M, stock 20”." }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
  if (!Number.isSafeInteger(stock) || stock < 0 || stock > 1000000) {
    return new Response(
      JSON.stringify({ response: "El stock inicial debe ser un número entero entre 0 y 1.000.000. Decime qué cantidad querés registrar." }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }

  const category = normalizeEppCategory(name);
  const displayName = name.charAt(0).toLocaleUpperCase("es-AR") + name.slice(1);
  return new Response(
    JSON.stringify({
      response: `📦 **Confirmar alta de EPP**\n\n¿Confirmás agregar este elemento al inventario?\n\n* **Nombre:** ${displayName}\n* **Categoría:** ${category}\n* **Stock inicial:** ${stock} unidades\n* **Marca:** ${brand || "No especificada"}\n* **Modelo:** ${typeModel || "No especificado"}\n* **Certificación:** No especificada`,
      pendingAction: {
        type: "add_epp_item",
        args: {
          name: displayName,
          category,
          stock,
          brand,
          type_model: typeModel,
        },
      },
    }),
    { headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ error: "No autorizado" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: authError } = await supabaseClient.auth.getUser(token);
    if (authError || !userData.user) {
      return new Response(
        JSON.stringify({ error: "No autorizado" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { messages: chatMessages } = await req.json();

    if (!chatMessages || !Array.isArray(chatMessages) || chatMessages.length === 0) {
      return new Response(
        JSON.stringify({ error: "Se requiere al menos un mensaje" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const lastMessage = chatMessages[chatMessages.length - 1];
    const userPrompt = String(lastMessage?.content || "").trim();
    const userPromptNorm = normalizeText(userPrompt);
    const supervisorId = userData.user.id;

    // 1. Get supervisor's company
    const { data: profile, error: profileError } = await supabaseClient
      .from("profiles")
      .select("company_id")
      .eq("id", supervisorId)
      .single();

    if (profileError || !profile?.company_id) {
      return new Response(
        JSON.stringify({ error: "El usuario no tiene una empresa asociada" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const companyId = profile.company_id;

    // 2. Fetch full real-time database context in parallel
    const [
      { data: locations },
      { data: employees },
      { data: eppItems },
      { data: transfers },
    ] = await Promise.all([
      supabaseClient
        .from("locations")
        .select("id, name, type, address, city, is_default, status")
        .eq("company_id", companyId),
      supabaseClient
        .from("employees")
        .select("id, name, dni_cuil, job_title, status")
        .eq("company_id", companyId)
        .eq("status", "activo"),
      supabaseClient
        .from("inventory_items")
        .select("id, name, category, metadata, location_stock(quantity)")
        .eq("company_id", companyId)
        .eq("type", "epp")
        .eq("status", "activo"),
      supabaseClient
        .from("transfers")
        .select("id, tracking_code, status, origin_location_id, destination_location_id, created_at")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    const activeLocations = locations || [];
    const activeEmployees = employees || [];
    const activeEpps = (eppItems || []).map((item: any) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      brand: item.metadata?.brand ?? null,
      type_model: item.metadata?.type_model ?? null,
      stock: (item.location_stock || []).reduce((sum: number, row: any) => sum + (row.quantity || 0), 0),
    }));
    const recentTransfers = transfers || [];

    if (isEppCreationRequest(userPromptNorm)) {
      return createEppActionResponse(userPrompt);
    }

    const CLAUDE_PROJECT_ID = Deno.env.get("CLAUDE_PROJECT_ID") || "35ded1b375ec566fb2c4f57894b8a9b280291bf858972c8c1632fcca64169dc7";
    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY") || Deno.env.get("CLAUDE_API_KEY");

    // Primary Engine: Claude
    if (ANTHROPIC_API_KEY) {
      try {
        const claudeRes = await fetch("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": ANTHROPIC_API_KEY,
            "anthropic-version": "2023-06-01",
            "anthropic-project": CLAUDE_PROJECT_ID,
          },
          body: JSON.stringify({
            model: "claude-opus-5-6",
            max_tokens: 8000, // incluye lo que usa para pensar
            output_config: { effort: "low" },
            system: `Sos el Asistente Inteligente de IfsinRem.
Responde en español de forma concisa y natural para voz.
Sedes (${activeLocations.length}): ${activeLocations.map((l: any) => l.name).join(", ")}.
Operarios (${activeEmployees.length}): ${activeEmployees.map((e: any) => e.name).join(", ")}.
EPP en Stock (${activeEpps.length}): ${activeEpps.map((i: any) => `${i.name} (${i.stock})`).join(", ")}.
Transferencias: ${recentTransfers.map((t: any) => t.tracking_code).join(", ")}.
Si pide crear un EPP, incluí un bloque JSON al final con action.type "add_epp_item" y args {name, category, stock, brand, type_model}. category debe ser uno de: cabeza, manos, pies, ocular, auditivo, respiratorio, altura, cuerpo, otro. No inventes nombre ni marca/modelo; stock debe ser 0 si no se indicó.
Si el usuario pide otra acción operativa, incluye al final un bloque JSON \`\`\`json{"action":{"type":"...","args":{...}}}\`\`\`.`,
            messages: chatMessages
              .filter((message: any) => (message.role === "user" || message.role === "assistant") && typeof message.content === "string")
              .slice(-8)
              .map((message: any) => ({ role: message.role, content: message.content })),
          }),
        });

        if (claudeRes.ok) {
          const claudeData = await claudeRes.json();
          const claudeText = (claudeData.content || []).filter((block: any) => block.type === "text").map((block: any) => block.text).join("");
          if (!claudeText || claudeData.stop_reason === "refusal") throw new Error(`Claude no respondió: ${claudeData.stop_reason}`);
          const jsonMatch = claudeText.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
          let pendingAction = null;
          let cleanText = claudeText;
          if (jsonMatch) {
            try {
              const parsed = JSON.parse(jsonMatch[1]);
              pendingAction = parsed.action || null;
              cleanText = claudeText.replace(/```(?:json)?[\s\S]*?```/, "").trim();
            } catch (_) {}
          }
          return new Response(
            JSON.stringify({ response: cleanText, pendingAction }),
            { headers: { ...corsHeaders, "Content-Type": "application/json" } }
          );
        }
        console.warn("Claude API error:", claudeRes.status, await claudeRes.text());
      } catch (err) {
        console.warn("Claude API call error in edge function:", err);
      }
    }

    // Secondary Engine: TypeSafe AI (Jev / System One) for sub-100ms intent decision
    const TYPESAFE_API_KEY = Deno.env.get("TYPESAFE_API_KEY");

    let decisionIntent = "query_info";
    let decisionTopic = "general";

    if (TYPESAFE_API_KEY) {
      try {
        const typeSafeResponse = await fetch("https://api.typesafe.ai/v1/systemone", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${TYPESAFE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "jev-latest",
            state: {
              user_text: userPrompt,
              known_locations_count: activeLocations.length,
              known_employees_count: activeEmployees.length,
              known_epp_count: activeEpps.length,
              transfers_count: recentTransfers.length,
            },
            questions: {
              intent: {
                type: "choice",
                instructions: "Determine the user's primary intention from the input message.",
                criteria: {
                  query_info: "The user is asking questions, requesting stats, counts, locations, employees, or stock status.",
                  quick_epp_delivery: "The user wants to deliver or register EPP/protection gear to a worker or employee.",
                  add_employee: "The user wants to register, hire, or create a new employee/worker in the system.",
                  update_employee: "The user wants to modify, edit, or update existing employee details (DNI, role, phone).",
                  add_epp_item: "The user wants to create a new EPP or product in the inventory catalog.",
                  create_location: "The user wants to create a new location, site, branch, or warehouse/depósito.",
                  create_transfer: "The user wants to transfer stock or items between two locations/depósitos.",
                  receive_transfer: "The user wants to receive or confirm arrival of a stock transfer with a code or QR.",
                  quick_stock_reception: "The user wants to register incoming merchandise or direct stock entry.",
                  general_greeting: "The user is saying hello, greeting, or asking general help about capabilities.",
                },
              },
              query_topic: {
                type: "choice",
                instructions: "What topic is the user asking about?",
                criteria: {
                  locations: "Locations, sites, branches, warehouses, depósitos, obras.",
                  inventory: "Stock, EPP catalog, protective equipment availability, materials.",
                  employees: "Workers, staff, employees, job titles, DNIs.",
                  transfers: "Stock transfers, shipments, remitos, tracking codes.",
                  receptions: "Receiving stock, incoming packages, purchase entries.",
                  general: "General system questions, greeting, or unsupported queries.",
                },
              },
            },
          }),
        });

        if (typeSafeResponse.ok) {
          const typeSafeData = await typeSafeResponse.json();
          decisionIntent = typeSafeData.intent?.choice || "query_info";
          decisionTopic = typeSafeData.query_topic?.choice || "general";
        }
      } catch (err) {
        console.warn("TypeSafe API error fallback:", err);
      }
    }

    // Fallback keyword parsing if TypeSafe is unavailable or for exact rule overrides
    if (
      userPromptNorm.includes("cuantas ubicaciones") ||
      userPromptNorm.includes("que ubicaciones") ||
      userPromptNorm.includes("cuales son las ubicaciones") ||
      userPromptNorm.includes("lista de ubicaciones") ||
      userPromptNorm.includes("depositos") ||
      userPromptNorm.includes("sucursales")
    ) {
      decisionIntent = "query_info";
      decisionTopic = "locations";
    } else if (isEppCreationRequest(userPromptNorm)) {
      decisionIntent = "add_epp_item";
    } else if (
      userPromptNorm.includes("cuanto stock") ||
      userPromptNorm.includes("que stock") ||
      userPromptNorm.includes("inventario") ||
      userPromptNorm.includes("catalogo")
    ) {
      decisionIntent = "query_info";
      decisionTopic = "inventory";
    } else if (
      userPromptNorm.includes("cuantos operarios") ||
      userPromptNorm.includes("que operarios") ||
      userPromptNorm.includes("lista de empleados") ||
      userPromptNorm.includes("trabajadores")
    ) {
      decisionIntent = "query_info";
      decisionTopic = "employees";
    } else if (
      userPromptNorm.includes("transferencias activas") ||
      userPromptNorm.includes("estado de transferencias") ||
      userPromptNorm.includes("envios en transito")
    ) {
      decisionIntent = "query_info";
      decisionTopic = "transfers";
    } else if (
      userPromptNorm.includes("crear ubicacion") ||
      userPromptNorm.includes("nueva obra") ||
      userPromptNorm.includes("nuevo deposito") ||
      userPromptNorm.includes("nueva sucursal") ||
      userPromptNorm.includes("crear deposito")
    ) {
      decisionIntent = "create_location";
    } else if (
      userPromptNorm.includes("transferir") ||
      userPromptNorm.includes("crear transferencia") ||
      userPromptNorm.includes("mover stock")
    ) {
      decisionIntent = "create_transfer";
    } else if (
      userPromptNorm.includes("recibir transferencia") ||
      userPromptNorm.includes("recepcionar transferencia") ||
      userPromptNorm.includes("confirmar recepcion")
    ) {
      decisionIntent = "receive_transfer";
    } else if (
      userPromptNorm.includes("ingreso de stock") ||
      userPromptNorm.includes("recibir mercaderia") ||
      userPromptNorm.includes("ingreso de mercaderia")
    ) {
      decisionIntent = "quick_stock_reception";
    } else if (
      userPromptNorm.includes("entregar") ||
      userPromptNorm.includes("entregado") ||
      userPromptNorm.includes("dar epp") ||
      userPromptNorm.includes("entrega de")
    ) {
      decisionIntent = "quick_epp_delivery";
    } else if (
      userPromptNorm.includes("nuevo operario") ||
      userPromptNorm.includes("registrar operario") ||
      userPromptNorm.includes("dar de alta operario") ||
      userPromptNorm.includes("alta de operario")
    ) {
      decisionIntent = "add_employee";
    }

    // ==========================================
    // 4. ACTION DISPATCH & RESPONSE GENERATION
    // ==========================================

    if (decisionIntent === "add_epp_item") {
      return createEppActionResponse(userPrompt);
    }

    // --- CASE A: INFORMATIONAL QUERIES ---
    if (decisionIntent === "query_info" || decisionIntent === "general_greeting") {
      let infoResponse = "";

      if (decisionTopic === "locations" || userPromptNorm.includes("ubicacion") || userPromptNorm.includes("deposito") || userPromptNorm.includes("obra") || userPromptNorm.includes("sucursal")) {
        const count = activeLocations.length;
        if (count === 0) {
          infoResponse = `📍 **Ubicaciones de la empresa:**\n\nActualmente la empresa no tiene ubicaciones adicionales registradas (se utiliza la sede central por defecto).\n\n💡 Podés pedirme: *"Crear nueva obra llamada Obra Norte"* o *"Crear depósito en Avellaneda"* para dar de alta una nueva.`;
        } else {
          const typeIcons: Record<string, string> = {
            central: "🏢",
            deposito: "📦",
            obra: "🏗️",
            planta: "🏭",
            panol: "🔧",
            sucursal: "🏪",
            sector: "📐",
          };

          const locList = activeLocations
            .map((loc: any) => {
              const icon = typeIcons[loc.type] || "📍";
              const defaultTag = loc.is_default ? " *(Principal)*" : "";
              const details = [loc.address, loc.city].filter(Boolean).join(", ");
              return `* ${icon} **${loc.name}** (${loc.type || "general"})${defaultTag}${details ? ` - ${details}` : ""}`;
            })
            .join("\n");

          infoResponse = `📍 **Ubicaciones de la empresa (${count}):**\n\n${locList}`;
        }
      } else if (
        userPromptNorm.includes("stock bajo") ||
        userPromptNorm.includes("bajo stock") ||
        userPromptNorm.includes("poco stock") ||
        userPromptNorm.includes("pocos stock") ||
        userPromptNorm.includes("por agotarse") ||
        userPromptNorm.includes("se agota") ||
        userPromptNorm.includes("quedan pocos") ||
        userPromptNorm.includes("quedan pocas") ||
        userPromptNorm.includes("falta stock") ||
        userPromptNorm.includes("faltante") ||
        userPromptNorm.includes("faltantes") ||
        userPromptNorm.includes("escaso") ||
        userPromptNorm.includes("escasos")
      ) {
        const lowStock = activeEpps.filter((i: any) => (i.stock || 0) <= 5);
        if (lowStock.length === 0) {
          infoResponse = `✅ **No hay elementos con stock bajo.** Todos los ítems cuentan con más de 5 unidades disponibles.`;
        } else {
          infoResponse = `⚠️ **Elementos con Stock Bajo (≤ 5 un.):**\n\n${lowStock.map((l: any) => `* 🔴 **${l.name}**: quedan **${l.stock || 0} unidades**`).join("\n")}`;
        }
      } else if (decisionTopic === "inventory" || userPromptNorm.includes("stock") || userPromptNorm.includes("epp") || userPromptNorm.includes("insumo")) {
        const totalItems = activeEpps.length;
        const totalUnits = activeEpps.reduce((acc: number, curr: any) => acc + (curr.stock || 0), 0);
        const lowStock = activeEpps.filter((i: any) => (i.stock || 0) <= 5);

        const itemsPreview = activeEpps
          .slice(0, 8)
          .map((i: any) => `* **${i.name}**: ${i.stock || 0} unidades (${i.category || "general"})`)
          .join("\n");

        infoResponse = `📦 **Estado del Inventario Global**\n\n* **Ítems catalogados:** ${totalItems}\n* **Unidades totales en stock:** ${totalUnits}\n\n${itemsPreview}${totalItems > 8 ? `\n*... y ${totalItems - 8} elementos más.*` : ""}`;

        if (lowStock.length > 0) {
          infoResponse += `\n\n⚠️ **Alerta de stock bajo (≤ 5 un.):**\n${lowStock.map((l: any) => `* 🔴 ${l.name}: quedan ${l.stock || 0}`).join("\n")}`;
        }
      } else if (decisionTopic === "employees" || userPromptNorm.includes("operario") || userPromptNorm.includes("trabajador") || userPromptNorm.includes("empleado")) {
        const count = activeEmployees.length;
        const empPreview = activeEmployees
          .slice(0, 15)
          .map((e: any) => `* 👷 **${e.name}** (DNI: ${e.dni_cuil || "S/D"}) - ${e.job_title || "General"}`)
          .join("\n");

        infoResponse = `👷 **Operarios Registrados (${count}):**\n\n${empPreview}${count > 15 ? `\n*... y ${count - 15} operarios más.*` : ""}`;
      } else if (decisionTopic === "transfers" || userPromptNorm.includes("transferencia") || userPromptNorm.includes("envio")) {
        const count = recentTransfers.length;
        if (count === 0) {
          infoResponse = `🚚 **Transferencias:** No hay transferencias registradas recientemente.`;
        } else {
          const trfList = recentTransfers
            .slice(0, 5)
            .map((t: any) => {
              const orig = activeLocations.find((l: any) => l.id === t.origin_location_id)?.name || "Origen";
              const dest = activeLocations.find((l: any) => l.id === t.destination_location_id)?.name || "Destino";
              return `* 🚚 **${t.tracking_code}**: ${orig} ➔ ${dest} [**${t.status.toUpperCase()}**]`;
            })
            .join("\n");

          infoResponse = `🚚 **Transferencias Recientes (${count}):**\n\n${trfList}`;
        }
      } else {
        infoResponse = `👋 **Hola, soy el Asistente Inteligente de IfsinRem (TypeSafe AI)**\n\nPuedo ayudarte con cualquier consulta o acción del sistema en tiempo real:\n\n` +
          `* 📍 **Ubicaciones:** Consultar sedes o crear nuevas obras/depósitos.\n` +
          `* 🚚 **Transferencias:** Iniciar envíos entre depósitos o confirmar recepciones.\n` +
          `* 📦 **Inventario & EPP:** Consultar stock disponible o catalogar nuevos elementos.\n` +
          `* 👷 **Operarios & Entregas:** Entregar EPP con firma digital, dar de alta trabajadores o actualizar legajos.\n` +
          `* 📥 **Recepciones:** Registrar ingresos directos de mercadería.\n\n` +
          `¿Qué te gustaría hacer o consultar?`;
      }

      return new Response(
        JSON.stringify({ response: infoResponse }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- CASE B: CREATE LOCATION ---
    if (decisionIntent === "create_location") {
      let locName = "";
      const locMatch = userPrompt.match(/(?:ubicacion|obra|deposito|sucursal|planta|panol)\s+(?:llamada|llamado|en)?\s*([a-zA-ZáéíóúÁÉÍÓÚñÑ0-9\s]+?)(?=\s+(?:en|tipo|con)|$)/i);
      if (locMatch?.[1]) {
        locName = locMatch[1].trim();
      } else {
        locName = userPrompt.replace(/(?:crear|nueva|nuevo|dar de alta|agregar)\s+(?:ubicacion|obra|deposito|sucursal)/gi, "").trim();
      }

      locName = locName.charAt(0).toUpperCase() + locName.slice(1);
      let locType = "obra";
      if (userPromptNorm.includes("deposito")) locType = "deposito";
      else if (userPromptNorm.includes("planta") || userPromptNorm.includes("fabrica")) locType = "planta";
      else if (userPromptNorm.includes("panol")) locType = "panol";
      else if (userPromptNorm.includes("sucursal")) locType = "sucursal";
      else if (userPromptNorm.includes("central")) locType = "central";

      return new Response(
        JSON.stringify({
          response: `📍 **Confirmar nueva ubicación**\n\n¿Confirmás la creación de esta ubicación?\n\n* **Nombre:** ${locName || "Nueva Ubicación"}\n* **Tipo:** ${locType}\n* **Estado:** Activo`,
          pendingAction: {
            type: "create_location",
            args: {
              name: locName || "Nueva Ubicación",
              type: locType,
              status: "activo",
            },
          },
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- CASE C: CREATE TRANSFER ---
    if (decisionIntent === "create_transfer") {
      const qty = extractNumber(userPrompt, 1);
      // Find matching item
      const matchedEpp = activeEpps.find((item: any) =>
        userPromptNorm.includes(normalizeText(item.name)) ||
        userPromptNorm.includes(normalizeText(item.category || ""))
      ) || activeEpps[0];

      // Find origin and destination locations
      let originLoc = activeLocations.find((l: any) => l.is_default) || activeLocations[0];
      let destLoc = activeLocations.find((l: any) => !l.is_default) || activeLocations[1] || originLoc;

      for (const loc of activeLocations) {
        const normLoc = normalizeText(loc.name);
        if (userPromptNorm.includes(`de ${normLoc}`) || userPromptNorm.includes(`desde ${normLoc}`)) {
          originLoc = loc;
        }
        if (userPromptNorm.includes(`a ${normLoc}`) || userPromptNorm.includes(`para ${normLoc}`) || userPromptNorm.includes(`hacia ${normLoc}`)) {
          destLoc = loc;
        }
      }

      return new Response(
        JSON.stringify({
          response: `🚚 **Confirmar Transferencia de Stock**\n\n¿Confirmás iniciar esta transferencia?\n\n* **Origen:** ${originLoc?.name || "Depósito Central"}\n* **Destino:** ${destLoc?.name || "Obra / Destino"}\n* **Ítem:** ${qty}x ${matchedEpp?.name || "EPP"}\n* **Estado inicial:** Despachada / En tránsito`,
          pendingAction: {
            type: "create_transfer",
            args: {
              origin_location_id: originLoc?.id,
              destination_location_id: destLoc?.id,
              items: matchedEpp ? [{ item_id: matchedEpp.id, quantity: qty }] : [],
            },
          },
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- CASE D: RECEIVE TRANSFER ---
    if (decisionIntent === "receive_transfer") {
      const trfCodeMatch = userPrompt.match(/TRF-[\w-]+/i);
      const targetCode = trfCodeMatch ? trfCodeMatch[0].toUpperCase() : recentTransfers[0]?.tracking_code || "";
      const targetTrf = recentTransfers.find((t: any) => t.tracking_code?.toUpperCase() === targetCode);

      return new Response(
        JSON.stringify({
          response: `📥 **Confirmar Recepción de Transferencia**\n\n¿Confirmás que recibiste los materiales de la transferencia **${targetCode || "TRF-..."}** en destino?`,
          pendingAction: {
            type: "receive_transfer",
            args: {
              tracking_code: targetCode,
              transfer_id: targetTrf?.id,
            },
          },
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- CASE E: QUICK EPP DELIVERY ---
    if (decisionIntent === "quick_epp_delivery") {
      // Find employee
      let matchedEmp: any = null;
      for (const emp of activeEmployees) {
        const normEmp = normalizeText(emp.name);
        if (userPromptNorm.includes(normEmp)) {
          matchedEmp = emp;
          break;
        }
        const firstName = normEmp.split(" ")[0];
        if (firstName.length > 2 && userPromptNorm.includes(firstName)) {
          matchedEmp = emp;
          break;
        }
      }

      // Find EPP item
      const matchedEpps: any[] = [];
      const quantities: number[] = [];

      for (const item of activeEpps) {
        const normItem = normalizeText(item.name);
        const normCat = normalizeText(item.category || "");
        if (userPromptNorm.includes(normItem) || (normCat && userPromptNorm.includes(normCat))) {
          matchedEpps.push(item);
          quantities.push(extractNumber(userPrompt, 1));
        }
      }

      if (!matchedEmp) {
        return new Response(
          JSON.stringify({
            response: `⚠️ Detecté un pedido de entrega de EPP, pero no encontré al operario en la base de datos de la obra.\n\nOperarios disponibles:\n${activeEmployees.slice(0, 5).map((e: any) => `* ${e.name}`).join("\n")}\n\n💡 *Si es nuevo, podés decir: "Nuevo operario [Nombre] DNI [Número]"*.`,
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      if (matchedEpps.length === 0) {
        return new Response(
          JSON.stringify({
            response: `📋 **Entregar EPP a ${matchedEmp.name}**\n\nNo identifiqué el elemento. Decime qué entregar, por ejemplo: *"Entregar casco a ${matchedEmp.name}"* o *"Entregar 2 guantes a ${matchedEmp.name}"*.`,
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const itemsList = matchedEpps.map((epp, idx) => `* **${quantities[idx] || 1}x ${epp.name}**`).join("\n");

      return new Response(
        JSON.stringify({
          response: `📋 **Confirmar entrega de EPP**\n\n¿Confirmás registrar la entrega para **${matchedEmp.name}** (DNI: ${matchedEmp.dni_cuil || "S/D"})?\n\n${itemsList}\n\n*(Quedará registrado pendiente de firma digital)*`,
          pendingAction: {
            type: "quick_epp_delivery",
            args: {
              employee_id: matchedEmp.id,
              epp_item_ids: matchedEpps.map((e) => e.id),
              quantities: quantities,
            },
          },
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- CASE F: ADD EMPLOYEE ---
    if (decisionIntent === "add_employee") {
      let name = "";
      let dni = "";
      let jobTitle = "General";

      const dniFormatted = userPrompt.match(/\b\d{2}-\d{8}-\d\b/);
      if (dniFormatted) {
        dni = dniFormatted[0];
      } else {
        const dniMatch = userPrompt.match(/(?:dni|cuil|cuit)\s*:?\s*([\d][\d\s.-]{5,18}[\d])/i) || userPrompt.match(/\b\d{7,9}\b/);
        if (dniMatch) {
          dni = (dniMatch[1] || dniMatch[0]).replace(/[\s.-]+/g, "");
        }
      }

      const nameMatch = userPrompt.match(/(?:operario|trabajador|llamado|alta a|registrar)\s+([a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+?)(?=\s+(?:con\s+)?(?:dni|cuil|cuit)|\s+puesto|\s+cargo|$)/i);
      if (nameMatch?.[1]) {
        name = nameMatch[1].trim().replace(/\b(de|la|el|un|una|llamado|llamada)\b/gi, "").trim();
      }

      name = name
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
        .join(" ");

      const jobMatch = userPrompt.match(/(?:puesto|cargo|como)\s+([a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+?)(?=\s+(?:con\s+)?(?:dni|cuil)|$)/i);
      if (jobMatch?.[1]) {
        jobTitle = jobMatch[1].trim();
      }

      return new Response(
        JSON.stringify({
          response: `👤 **Confirmar alta de operario**\n\n¿Confirmás que querés dar de alta al siguiente trabajador en la obra?\n\n* **Nombre:** ${name || "Nuevo Trabajador"}\n* **DNI/CUIL:** ${dni || "Sin especificar"}\n* **Puesto:** ${jobTitle}`,
          pendingAction: {
            type: "add_employee",
            args: {
              name: name || "Nuevo Trabajador",
              dni_cuil: dni || "S/D",
              job_title: jobTitle,
            },
          },
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- CASE G: QUICK STOCK RECEPTION ---
    if (decisionIntent === "quick_stock_reception") {
      const qty = extractNumber(userPrompt, 10);
      const matchedEpp = activeEpps.find((i: any) =>
        userPromptNorm.includes(normalizeText(i.name))
      ) || activeEpps[0];
      const targetLoc = activeLocations.find((l: any) => l.is_default) || activeLocations[0];

      return new Response(
        JSON.stringify({
          response: `📥 **Confirmar Ingreso Directo de Mercadería**\n\n¿Confirmás ingresar stock al inventario?\n\n* **Elemento:** ${matchedEpp?.name || "Ítem de stock"}\n* **Cantidad:** ${qty} unidades\n* **Ubicación:** ${targetLoc?.name || "Depósito Central"}`,
          pendingAction: {
            type: "quick_stock_reception",
            args: {
              item_id: matchedEpp?.id,
              location_id: targetLoc?.id,
              quantity: qty,
              notes: "Ingreso directo por comando de voz IA",
            },
          },
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- DEFAULT FALLBACK ---
    return new Response(
      JSON.stringify({
        response: `🎙️ He recibido tu consulta. Podés preguntarme sobre ubicaciones, transferencias, inventario, o dictar entregas de EPP y altas de operarios.`,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("ai-assistant error:", error);
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : "Error desconocido" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
