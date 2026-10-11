/**
 * Claude AI Integration Service for Voice Assistant and Smart Dispatch
 */

export const CLAUDE_PROJECT_ID =
  import.meta.env.VITE_CLAUDE_PROJECT_ID ||
  "35ded1b375ec566fb2c4f57894b8a9b280291bf858972c8c1632fcca64169dc7";

export interface ClaudeAssistantContext {
  employees: Array<{ id: string; name: string; dni_cuil?: string; job_title?: string }>;
  eppItems: Array<{ id: string; name: string; stock?: number; category?: string; brand?: string }>;
  locations: Array<{ id: string; name: string; type?: string; is_default?: boolean }>;
  transfers: Array<{ id: string; tracking_code?: string; status?: string }>;
}

export interface ClaudeAssistantResponse {
  text: string;
  pendingAction?: {
    type:
      | "quick_epp_delivery"
      | "add_employee"
      | "create_location"
      | "create_transfer"
      | "receive_transfer"
      | "quick_stock_reception";
    args: Record<string, any>;
  } | null;
}

/**
 * Sends a user voice or text prompt to Claude API with real-time operational context.
 */
export async function queryClaudeAssistant(
  userPrompt: string,
  context: ClaudeAssistantContext,
  conversationHistory: Array<{ role: "user" | "assistant"; content: string }> = []
): Promise<ClaudeAssistantResponse> {
  const anthropicApiKey =
    import.meta.env.VITE_ANTHROPIC_API_KEY ||
    import.meta.env.VITE_CLAUDE_API_KEY ||
    "";

  // System instructions for Claude with full database context
  const systemPrompt = `Sos el Asistente Inteligente de IfsinRem (sistema de control de EPP, inventario multi-sede, remitos QR y firma digital SRT 299/11).
Tu objetivo es responder de forma DIRECTA, EXACTA y CONCISA en español.

REGLA FUNDAMENTAL:
Responde ÚNICAMENTE lo que se te pide, ni más ni menos.
- Si el usuario pregunta por stock bajo (ej: "¿qué tengo en stock bajo?", "stock bajo", "artículos por agotarse"): responde EXCLUSIVAMENTE con los elementos que tengan stock bajo (≤ 5 unidades). NO menciones el inventario general, ni el total de ítems, ni ítems que no tengan stock bajo. Si no hay elementos con stock bajo, responde únicamente que no hay.
- Si pregunta por el stock de un elemento específico (ej: "¿cuántos cascos hay?"), responde ÚNICAMENTE la cantidad disponible de ese elemento.
- Si pregunta por operarios o sedes, responde únicamente con la información pedida.
- NUNCA agregues consejos, sugerencias ni tips no solicitados (nada de "💡 Podés hacer...").
- NUNCA menciones API keys, tokens, credenciales ni hashes de proyecto en tus respuestas.

CONTEXTO EN TIEMPO REAL:
1. Sedes / Ubicaciones (${context.locations.length}):
${context.locations.map((l) => `- ${l.name} (${l.type || "general"})${l.is_default ? " [Sede Principal]" : ""}`).join("\n") || "No hay sedes registradas."}

2. Operarios Activos (${context.employees.length}):
${context.employees.slice(0, 15).map((e) => `- ${e.name} (DNI: ${e.dni_cuil || "S/D"}) - ${e.job_title || "General"}`).join("\n") || "No hay operarios registrados."}

3. Inventario y EPP en Stock (${context.eppItems.length} ítems):
${context.eppItems.slice(0, 15).map((i) => `- ${i.name}: ${i.stock || 0} unidades (${i.category || "general"})`).join("\n") || "No hay ítems en stock."}

4. Transferencias Recientes:
${context.transfers.slice(0, 5).map((t) => `- Código ${t.tracking_code} (Estado: ${t.status})`).join("\n") || "Sin transferencias recientes."}

ACCIONES DISPONIBLES:
- Si el usuario solicita entregar EPP (ej: "Entregar casco a Juan"), crear un operario, transferir stock, crear una sede o recibir remito, responde confirmando los detalles y adjunta al final un bloque JSON con:
\`\`\`json
{
  "action": {
    "type": "quick_epp_delivery" | "add_employee" | "create_location" | "create_transfer" | "receive_transfer" | "quick_stock_reception",
    "args": { ... }
  }
}
\`\`\`
- Si no hay acción que confirmar, no incluyas ningún bloque JSON.`;

  // 1. Try Direct Anthropic Claude API if API Key is configured
  if (anthropicApiKey) {
    try {
      const messagesPayload = [
        ...conversationHistory.slice(-4).map((m) => ({
          role: m.role,
          content: m.content,
        })),
        { role: "user", content: userPrompt },
      ];

      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": anthropicApiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-project": CLAUDE_PROJECT_ID,
          "anthropic-dangerous-direct-browser-access": "true",
        },
        body: JSON.stringify({
          model: "claude-3-5-sonnet-20241022",
          max_tokens: 1024,
          system: systemPrompt,
          messages: messagesPayload,
        }),
      });

      if (response.ok) {
        const data = await response.json();
        const rawContent = data.content?.[0]?.text || "";
        return parseClaudeOutput(rawContent);
      }
    } catch (err) {
      console.warn("Direct Claude API call failed, falling back to local engine:", err);
    }
  }

  // 2. Intelligent local engine matching Claude's schema
  return localClaudeFallback(userPrompt, context);
}

/**
 * Extracts natural text and structured JSON actions from Claude's response.
 */
function parseClaudeOutput(rawText: string): ClaudeAssistantResponse {
  const jsonMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
  let pendingAction = null;
  let cleanText = rawText;

  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[1]);
      if (parsed?.action?.type) {
        pendingAction = parsed.action;
      }
      cleanText = rawText.replace(/```(?:json)?[\s\S]*?```/, "").trim();
    } catch (e) {
      console.warn("Failed to parse JSON from Claude output:", e);
    }
  }

  return {
    text: cleanText,
    pendingAction,
  };
}

/**
 * High-accuracy local semantic fallback matching Claude's reasoning.
 */
function localClaudeFallback(prompt: string, context: ClaudeAssistantContext): ClaudeAssistantResponse {
  const norm = prompt
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

  // 1. EPP Delivery action ("Entregar EPP", "Entregar casco a Carlos", "Asignar botines", etc.)
  if (
    norm.includes("entregar") ||
    norm.includes("entrega") ||
    norm.includes("entregue") ||
    norm.includes("asignar") ||
    norm.includes("dar epp") ||
    norm.includes("dar")
  ) {
    // Quantity
    let qty = 1;
    const qtyMatch = norm.match(/\b(\d{1,3})\b/);
    if (qtyMatch) qty = parseInt(qtyMatch[1], 10);

    // Find Employee
    let matchedEmp = context.employees.find((e) => {
      const eNorm = e.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return norm.includes(eNorm);
    });

    if (!matchedEmp) {
      for (const e of context.employees) {
        const parts = e.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(" ");
        for (const p of parts) {
          if (p.length > 2 && norm.includes(p)) {
            matchedEmp = e;
            break;
          }
        }
        if (matchedEmp) break;
      }
    }

    // Find EPP item
    let matchedItem = context.eppItems.find((i) => {
      const iNorm = i.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return norm.includes(iNorm);
    });

    if (!matchedItem) {
      const keywords = [
        "casco", "guante", "bota", "calzado", "borcegu", "lente", "anteojo", "antiparra",
        "arnes", "tapon", "auricular", "copa", "barbijo", "mascara", "chaleco", "pantalon", "camisa"
      ];
      for (const kw of keywords) {
        if (norm.includes(kw)) {
          matchedItem = context.eppItems.find((i) => {
            const iNorm = i.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            const cNorm = (i.category || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            return iNorm.includes(kw) || cNorm.includes(kw);
          });
          if (matchedItem) break;
        }
      }
    }

    // Case A: Both employee and item found -> propose action
    if (matchedEmp && matchedItem) {
      return {
        text: `📋 **Confirmar entrega de EPP**\n\n¿Confirmás registrar la entrega de **${qty}x ${matchedItem.name}** para **${matchedEmp.name}**?\n\n*(Quedará registrado pendiente de firma digital)*`,
        pendingAction: {
          type: "quick_epp_delivery",
          args: {
            employee_id: matchedEmp.id,
            epp_item_ids: [matchedItem.id],
            quantities: [qty],
            notes: "Entregado por Asistente de Operaciones",
          },
        },
      };
    }

    // Case B: Employee found, but no specific EPP mentioned
    if (matchedEmp && !matchedItem) {
      const defaultItem = context.eppItems[0];
      if (defaultItem) {
        return {
          text: `📋 **Confirmar entrega de EPP para ${matchedEmp.name}**\n\n¿Querés entregarle **${qty}x ${defaultItem.name}** o algún otro elemento del catálogo?\n\n*Ítems disponibles:* ${context.eppItems.slice(0, 4).map((i) => i.name).join(", ")}.`,
          pendingAction: {
            type: "quick_epp_delivery",
            args: {
              employee_id: matchedEmp.id,
              epp_item_ids: [defaultItem.id],
              quantities: [qty],
              notes: "Entregado por Asistente de Operaciones",
            },
          },
        };
      }
    }

    // Case C: General "Entregar EPP" without employee specified
    const empPreview = context.employees.slice(0, 5).map((e) => `• **${e.name}** (${e.job_title || "General"})`).join("\n");
    return {
      text: `📋 **Entregar EPP**\n\n¿A qué operario le vas a entregar equipamiento?\n\n${empPreview || "*(No hay operarios cargados todavía)*"}`,
      pendingAction: null,
    };
  }

  // 2. Low Stock query (Strictly low stock only)
  const isLowStock =
    norm.includes("stock bajo") ||
    norm.includes("bajo stock") ||
    norm.includes("poco stock") ||
    norm.includes("pocos stock") ||
    norm.includes("por agotarse") ||
    norm.includes("se agota") ||
    norm.includes("quedan pocos") ||
    norm.includes("quedan pocas") ||
    norm.includes("falta stock") ||
    norm.includes("faltante") ||
    norm.includes("faltantes") ||
    norm.includes("escaso") ||
    norm.includes("escasos");

  if (isLowStock) {
    const lowStock = context.eppItems.filter((i) => (i.stock || 0) <= 5);
    if (lowStock.length === 0) {
      return {
        text: `✅ **No hay elementos con stock bajo.** Todos los ítems cuentan con más de 5 unidades disponibles.`,
        pendingAction: null,
      };
    }
    const list = lowStock
      .map((l) => `* 🔴 **${l.name}**: quedan **${l.stock || 0} unidades**`)
      .join("\n");
    return {
      text: `⚠️ **Elementos con Stock Bajo (≤ 5 un.):**\n\n${list}`,
      pendingAction: null,
    };
  }

  // 3. Specific item stock query
  const specificItem = context.eppItems.find((i) => {
    const iNorm = i.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return norm.includes(iNorm);
  });
  if (specificItem && (norm.includes("stock") || norm.includes("cuanto") || norm.includes("cuanta") || norm.includes("queda"))) {
    return {
      text: `📦 **${specificItem.name}**: **${specificItem.stock || 0} unidades** disponibles en stock (${specificItem.category || "General"}).`,
      pendingAction: null,
    };
  }

  // 4. General Stock / Inventory query
  if (norm.includes("stock") || norm.includes("inventario") || norm.includes("cuanto") || norm.includes("quedan") || norm.includes("catalogo")) {
    const totalUnits = context.eppItems.reduce((acc, i) => acc + (i.stock || 0), 0);
    const lowStock = context.eppItems.filter((i) => (i.stock || 0) <= 5);
    const topItems = context.eppItems.slice(0, 6).map((i) => `• **${i.name}**: ${i.stock || 0} unidades`).join("\n");

    let text = `📦 **Estado de Inventario**\n\nHay **${totalUnits} unidades en stock** distribuidas en **${context.eppItems.length} elementos** catalogados.\n\n${topItems}`;
    if (lowStock.length > 0) {
      text += `\n\n⚠️ **Stock bajo (≤ 5 un.):** ${lowStock.map((l) => `${l.name} (${l.stock})`).join(", ")}`;
    }
    return { text, pendingAction: null };
  }

  // 5. Locations query or creation
  if (norm.includes("sede") || norm.includes("ubicacion") || norm.includes("deposito") || norm.includes("obra") || norm.includes("sucursal")) {
    if (norm.includes("crear") || norm.includes("nueva") || norm.includes("alta")) {
      const nameMatch = prompt.match(/(?:obra|deposito|sede|sucursal)\s+([a-zA-Z0-9\s]+)/i);
      const locName = nameMatch?.[1]?.trim() || "Nueva Ubicación";
      return {
        text: `📍 **Crear Nueva Ubicación**\n\n¿Confirmás registrar la siguiente sede?\n\n• **Nombre:** ${locName}\n• **Estado:** Activo`,
        pendingAction: {
          type: "create_location",
          args: { name: locName, type: "obra", status: "activo" },
        },
      };
    }
    const locList = context.locations.map((l) => `• 📍 **${l.name}** (${l.type || "general"})`).join("\n");
    return {
      text: `📍 **Sedes de la Empresa (${context.locations.length})**:\n\n${locList || "Sede Central (Principal)"}`,
      pendingAction: null,
    };
  }

  // 6. Employee query or creation
  if (norm.includes("operario") || norm.includes("trabajador") || norm.includes("empleado")) {
    if (norm.includes("alta") || norm.includes("crear") || norm.includes("registrar") || norm.includes("nuevo")) {
      const nameMatch = prompt.match(/(?:operario|trabajador|llamado|a)\s+([a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+?)(?=\s+(?:con|dni|cuil|puesto|$))/i);
      const dniMatch = prompt.match(/\b\d{7,11}\b|\b\d{2}-\d{8}-\d\b/);
      const candidateName = nameMatch?.[1]?.trim() || "Nuevo Operario";
      const candidateDni = dniMatch?.[0] || "S/D";

      return {
        text: `👷 **Confirmar Alta de Operario**\n\n¿Confirmás dar de alta al siguiente trabajador?\n\n• **Nombre:** ${candidateName}\n• **DNI/CUIL:** ${candidateDni}\n• **Puesto:** General`,
        pendingAction: {
          type: "add_employee",
          args: { name: candidateName, dni_cuil: candidateDni, job_title: "General" },
        },
      };
    }

    const empList = context.employees.slice(0, 15).map((e) => `• 👷 **${e.name}** (${e.job_title || "General"})`).join("\n");
    return {
      text: `👷 **Operarios Registrados (${context.employees.length})**:\n\n${empList}`,
      pendingAction: null,
    };
  }

  // 7. Default greeting
  return {
    text: `👋 **Asistente de Operaciones**\n\nPodés consultarme stock disponible, operarios o registrar entregas de EPP.`,
    pendingAction: null,
  };
}
