import { beforeEach, describe, expect, it, vi } from "vitest";

const calls: { table?: string; fn?: string; op?: string; value?: any }[] = [];
let updated: { id: string }[] = [{ id: "d1" }];

vi.mock("@/lib/telemetry", () => ({ trackEvent: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => {
  const query = (table: string) => {
    let result: any = { data: [], error: null };
    const q: any = {
      insert: (value: any) => { calls.push({ table, op: "insert", value }); result = { data: { id: "i1", company_id: "c1", ...value }, error: null }; return q; },
      update: (value: any) => { calls.push({ table, op: "update", value }); result = { data: updated, error: null }; return q; },
      then: (ok: any, fail: any) => Promise.resolve(result).then(ok, fail),
    };
    for (const name of ["select", "eq", "order", "range", "single"]) q[name] = () => q;
    return q;
  };
  return {
    supabase: {
      from: query,
      rpc: async (fn: string, value: any) => { calls.push({ fn, value }); return { data: 0, error: null }; },
      storage: { from: () => ({ upload: async () => { calls.push({ op: "upload" }); return { error: null }; } }) },
      functions: { invoke: async (fn: string) => { calls.push({ fn }); return { data: { success: true, delivery: { id: "d1" } }, error: null }; } },
    },
  };
});

import { addEPPItem, signEPPDelivery } from "./eppService";

const PNG = "data:image/png;base64,iVBORw0KGgo=";
const audit = Promise.resolve({ ip_address: "", geolocation: "" });

beforeEach(() => {
  calls.length = 0;
  updated = [{ id: "d1" }];
});

describe("addEPPItem", () => {
  it("manda solo columnas que existen y carga el stock por la función de la base", async () => {
    await addEPPItem("c1", { name: "Casco", description: null, category: "cabeza", stock: 12, brand: "3M", type_model: "H-700", certified: null });
    const row = calls.find((c) => c.op === "insert")!.value;
    for (const column of ["brand", "type_model", "certified", "certification_body", "certification_number", "stock"]) {
      expect(row).not.toHaveProperty(column);
    }
    expect(row.metadata).toMatchObject({ brand: "3M", type_model: "H-700", certified: null });
    expect(calls.find((c) => c.fn === "adjust_item_stock")!.value).toMatchObject({ p_item_id: "i1", p_total: 12, p_delta: null });
  });
});

describe("signEPPDelivery", () => {
  it("guarda observaciones y texto aceptado antes de firmar", async () => {
    await signEPPDelivery("d1", PNG, audit, { observations: " Faltó un guante ", statement: "Recibí" });
    expect(calls.map((c) => c.op ?? c.fn)).toEqual(["update", "upload", "sign-delivery"]);
    expect(calls[0].value).toEqual({ worker_observations: "Faltó un guante", accepted_statement: "Recibí" });
  });

  it("no firma dos veces la misma entrega", async () => {
    updated = [];
    await expect(signEPPDelivery("d1", PNG, audit)).rejects.toThrow("ya está firmada");
    expect(calls.some((c) => c.fn === "sign-delivery" || c.op === "upload")).toBe(false);
  });
});
