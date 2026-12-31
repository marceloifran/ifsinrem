import { beforeEach, describe, expect, it, vi } from "vitest";

const service = vi.hoisted(() => ({
  checkWorkerHasSignedBefore: vi.fn(),
  getSignatureUrl: vi.fn(),
}));
vi.mock("@/services/eppService", () => service);

import { queryClient } from "@/lib/queryClient";
import type { EPPDelivery } from "@/services/eppService";
import { eppKeys, getCachedSignatureUrl, hasWorkerSignedBefore, syncDelivery } from "./useEPPData";

const delivery = (id: string, status = "pendiente", employee_id = "e1") =>
  ({ id, status, employee_id, company_id: "c1", quantity: 1 }) as EPPDelivery;
const listKey = eppKeys.deliveries("c1");
const historyKey = eppKeys.employeeDeliveries("c1", "e1");

beforeEach(() => {
  queryClient.clear();
  vi.resetAllMocks();
});

describe("syncDelivery", () => {
  it("agrega una entrega nueva al principio de la lista", async () => {
    queryClient.setQueryData(listKey, [delivery("d1")]);
    await syncDelivery(delivery("d2"));
    expect(queryClient.getQueryData<EPPDelivery[]>(listKey)?.map((d) => d.id)).toEqual(["d2", "d1"]);
  });

  it("marca la firma en la lista y en el historial sin duplicar", async () => {
    queryClient.setQueryData(listKey, [delivery("d1"), delivery("d2")]);
    queryClient.setQueryData(historyKey, { pages: [[delivery("d1")], [delivery("d2")]], pageParams: [0, 1] });
    await syncDelivery(delivery("d2", "firmado"));
    expect(queryClient.getQueryData<EPPDelivery[]>(listKey)?.map((d) => d.status)).toEqual(["pendiente", "firmado"]);
    expect(queryClient.getQueryData<{ pages: EPPDelivery[][] }>(historyKey)?.pages.flat().map((d) => d.status)).toEqual(["pendiente", "firmado"]);
  });

  it("pide de nuevo el historial del operario cuando la entrega es nueva", async () => {
    queryClient.setQueryData(historyKey, { pages: [[delivery("d1")]], pageParams: [0] });
    await syncDelivery(delivery("d2"));
    expect(queryClient.getQueryState(historyKey)?.isInvalidated).toBe(true);
  });

  it("una respuesta vieja en camino no pisa la firma", async () => {
    queryClient.setQueryData(listKey, [delivery("d1")]);
    let finish: (rows: EPPDelivery[]) => void = () => {};
    const old = queryClient
      .fetchQuery({ queryKey: listKey, queryFn: () => new Promise<EPPDelivery[]>((resolve) => (finish = resolve)), staleTime: 0 })
      .catch(() => undefined);
    await syncDelivery(delivery("d1", "firmado"));
    finish([delivery("d1")]);
    await old;
    expect(queryClient.getQueryData<EPPDelivery[]>(listKey)?.[0].status).toBe("firmado");
  });
});

describe("hasWorkerSignedBefore", () => {
  it("responde con lo cargado si ya hay una firma", async () => {
    queryClient.setQueryData(listKey, [delivery("d1", "firmado")]);
    expect(await hasWorkerSignedBefore("c1", "e1")).toBe(true);
    expect(service.checkWorkerHasSignedBefore).not.toHaveBeenCalled();
  });

  it("consulta la base si en lo cargado no aparece", async () => {
    queryClient.setQueryData(listKey, [delivery("d1", "firmado", "otro")]);
    service.checkWorkerHasSignedBefore.mockResolvedValue(true);
    expect(await hasWorkerSignedBefore("c1", "e1")).toBe(true);
    expect(service.checkWorkerHasSignedBefore).toHaveBeenCalledWith("e1");
  });
});

describe("getCachedSignatureUrl", () => {
  it("pide el enlace una sola vez por firma", async () => {
    service.getSignatureUrl.mockResolvedValue("https://firma");
    await getCachedSignatureUrl("a.png");
    await getCachedSignatureUrl("a.png");
    expect(service.getSignatureUrl).toHaveBeenCalledTimes(1);
  });
});
