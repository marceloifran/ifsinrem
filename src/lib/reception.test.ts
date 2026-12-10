import { describe, it, expect } from "vitest";
import {
  buildReceivedItemsPayload,
  detectReceptionExceptions,
  hasQuantityDifferences,
  inferExceptionType,
} from "./reception";
import type { TransferItem } from "@/types/inventory";

function makeItem(overrides: Partial<TransferItem> = {}): TransferItem {
  return {
    id: "ti-1",
    transfer_id: "tr-1",
    item_id: "item-1",
    item_name: "Casco",
    item_type: "epp",
    unit: "unidad",
    requested_qty: 10,
    dispatched_qty: 10,
    status: "pendiente",
    ...overrides,
  };
}

describe("buildReceivedItemsPayload", () => {
  it("defaults missing counts to dispatched quantity", () => {
    const items = [makeItem({ dispatched_qty: 8 })];
    const result = buildReceivedItemsPayload(items, {});
    expect(result).toEqual([
      {
        itemId: "item-1",
        dispatchedQty: 8,
        receivedQty: 8,
        differenceNotes: undefined,
      },
    ]);
  });

  it("adds difference notes when count differs", () => {
    const items = [makeItem({ item_id: "a", dispatched_qty: 10 })];
    const result = buildReceivedItemsPayload(items, { a: 7 });
    expect(result[0].receivedQty).toBe(7);
    expect(result[0].differenceNotes).toBe("Declarado en mano: 7 de 10");
  });

  it("handles undefined items list", () => {
    expect(buildReceivedItemsPayload(undefined, {})).toEqual([]);
  });
});

describe("detectReceptionExceptions", () => {
  it("auto-detects faltante when received < dispatched", () => {
    const received = [
      { itemId: "a", dispatchedQty: 10, receivedQty: 8 },
    ];
    const result = detectReceptionExceptions(received, []);
    expect(result).toHaveLength(1);
    expect(result[0].exceptionType).toBe("faltante");
    expect(result[0].declaredQty).toBe(10);
    expect(result[0].actualQty).toBe(8);
  });

  it("auto-detects sobrante when received > dispatched", () => {
    const received = [
      { itemId: "a", dispatchedQty: 5, receivedQty: 7 },
    ];
    const result = detectReceptionExceptions(received, []);
    expect(result[0].exceptionType).toBe("sobrante");
  });

  it("does not duplicate an already-logged exception for the same item", () => {
    const received = [
      { itemId: "a", dispatchedQty: 10, receivedQty: 8 },
    ];
    const logged = [
      {
        itemId: "a",
        exceptionType: "dano" as const,
        declaredQty: 10,
        actualQty: 8,
        notes: "Caja abierta",
      },
    ];
    const result = detectReceptionExceptions(received, logged);
    expect(result).toHaveLength(1);
    expect(result[0].exceptionType).toBe("dano");
  });

  it("keeps logged exceptions for conforming items", () => {
    const received = [
      { itemId: "a", dispatchedQty: 10, receivedQty: 10 },
    ];
    const logged = [
      {
        itemId: "a",
        exceptionType: "dano" as const,
        declaredQty: 10,
        actualQty: 10,
        notes: "Un par roto",
      },
    ];
    const result = detectReceptionExceptions(received, logged);
    expect(result).toHaveLength(1);
  });
});

describe("hasQuantityDifferences", () => {
  it("returns false when all counts match dispatched", () => {
    const items = [makeItem({ item_id: "a", dispatched_qty: 3 })];
    expect(hasQuantityDifferences(items, { a: 3 })).toBe(false);
  });

  it("returns false when counts are missing (default conforme)", () => {
    const items = [makeItem({ item_id: "a", dispatched_qty: 3 })];
    expect(hasQuantityDifferences(items, {})).toBe(false);
  });

  it("returns true on any mismatch", () => {
    const items = [
      makeItem({ item_id: "a", dispatched_qty: 3 }),
      makeItem({ item_id: "b", dispatched_qty: 5 }),
    ];
    expect(hasQuantityDifferences(items, { a: 3, b: 4 })).toBe(true);
  });
});

describe("inferExceptionType", () => {
  it("infers faltante / sobrante / dano", () => {
    expect(inferExceptionType(10, 8)).toBe("faltante");
    expect(inferExceptionType(10, 12)).toBe("sobrante");
    expect(inferExceptionType(10, 10)).toBe("dano");
  });
});
