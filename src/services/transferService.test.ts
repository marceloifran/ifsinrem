import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock Supabase client so importing the service doesn't need env/localStorage
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: vi.fn(),
    rpc: vi.fn(),
    storage: { from: vi.fn() },
    functions: { invoke: vi.fn() },
    auth: { getUser: vi.fn() },
  },
}));

import {
  generateTrackingCode,
  TRANSFER_STATUS_CONFIG,
  generateTransferQR,
} from "./transferService";
import type { TransferStatus } from "@/types/inventory";

describe("generateTrackingCode", () => {
  it("matches the TRF-YYMMDD-XXXXXXXX format with unambiguous charset", () => {
    const code = generateTrackingCode();
    expect(code).toMatch(/^TRF-\d{6}-[A-HJ-NP-Z2-9]{8}$/);
  });

  it("uses the current date in YYMMDD", () => {
    const code = generateTrackingCode();
    const expected = new Date().toISOString().slice(2, 10).replace(/-/g, "");
    expect(code).toContain(expected);
  });

  it("generates unique codes across calls", () => {
    const codes = new Set(Array.from({ length: 50 }, () => generateTrackingCode()));
    expect(codes.size).toBe(50);
  });
});

describe("TRANSFER_STATUS_CONFIG", () => {
  const allStatuses: TransferStatus[] = [
    "borrador",
    "preparada",
    "despachada",
    "en_transito",
    "recibida",
    "recibida_con_diferencias",
    "rechazada",
    "cancelada",
  ];

  it("has a config entry for every transfer status", () => {
    for (const status of allStatuses) {
      expect(TRANSFER_STATUS_CONFIG[status]).toBeDefined();
      expect(TRANSFER_STATUS_CONFIG[status].label).toBeTruthy();
    }
  });

  it("marks terminal states with step 0", () => {
    expect(TRANSFER_STATUS_CONFIG.rechazada.step).toBe(0);
    expect(TRANSFER_STATUS_CONFIG.cancelada.step).toBe(0);
  });

  it("orders the workflow steps monotonically", () => {
    expect(TRANSFER_STATUS_CONFIG.borrador.step).toBeLessThan(
      TRANSFER_STATUS_CONFIG.preparada.step,
    );
    expect(TRANSFER_STATUS_CONFIG.preparada.step).toBeLessThanOrEqual(
      TRANSFER_STATUS_CONFIG.despachada.step,
    );
  });
});

describe("generateTransferQR", () => {
  beforeEach(() => {
    vi.stubGlobal("window", { location: { origin: "https://app.test" } });
  });

  it("returns a data URL for a tracking code", async () => {
    const qr = await generateTransferQR("TRF-251210-1234");
    expect(qr).toMatch(/^data:image\//);
  });
});
