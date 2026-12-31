import { useEffect, useRef } from "react";
import { useQuery, type InfiniteData } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import {
  checkWorkerHasSignedBefore,
  collectSignatureAudit,
  getEmployees,
  getEPPItems,
  getEPPDeliveries,
  getSignatureUrl,
  type EPPDelivery,
  type SignatureAudit,
} from "@/services/eppService";

// Query keys
export const eppKeys = {
  all: ["epp"] as const,
  employees: (companyId: string) => [...eppKeys.all, "employees", companyId] as const,
  items: (companyId: string) => [...eppKeys.all, "items", companyId] as const,
  deliveries: (companyId: string) => [...eppKeys.all, "deliveries", companyId] as const,
  employeeDeliveries: (companyId: string, employeeId: string) =>
    [...eppKeys.all, "employee-deliveries", companyId, employeeId] as const,
};

// 1. Hook for employees list
export function useEmployees(companyId: string | undefined) {
  return useQuery({
    queryKey: eppKeys.employees(companyId || ""),
    queryFn: () => getEmployees(companyId!),
    enabled: !!companyId,
    staleTime: 1000 * 60 * 5, // 5 minutes fresh time
    gcTime: 1000 * 60 * 30,    // 30 minutes cache time
  });
}

// 2. Hook for EPP inventory items
export function useEPPItems(companyId: string | undefined) {
  return useQuery({
    queryKey: eppKeys.items(companyId || ""),
    queryFn: () => getEPPItems(companyId!),
    enabled: !!companyId,
    staleTime: 1000 * 60 * 5, // 5 minutes fresh time
    gcTime: 1000 * 60 * 30,    // 30 minutes cache time
  });
}

// 3. Hook for EPP deliveries log
export function useEPPDeliveries(companyId: string | undefined) {
  return useQuery({
    queryKey: eppKeys.deliveries(companyId || ""),
    queryFn: () => getEPPDeliveries(companyId!),
    enabled: !!companyId,
    staleTime: 1000 * 60 * 5, // 5 minutes fresh time
    gcTime: 1000 * 60 * 30,    // 30 minutes cache time
  });
}

/**
 * Refleja una entrega recién creada o firmada en las listas ya cargadas, sin volver
 * a bajar el historial. El stock sí se refresca, por detrás.
 */
export async function syncDelivery(delivery: EPPDelivery): Promise<void> {
  const { company_id: companyId, employee_id: employeeId, id } = delivery;
  const listKey = eppKeys.deliveries(companyId);
  const historyKey = eppKeys.employeeDeliveries(companyId, employeeId);
  const merge = (current: EPPDelivery) => (current.id === id ? { ...current, ...delivery } : current);

  void queryClient.invalidateQueries({ queryKey: eppKeys.items(companyId) });

  // Una respuesta pedida antes del cambio no puede pisar la lista actualizada.
  await Promise.all([
    queryClient.cancelQueries({ queryKey: listKey }),
    queryClient.cancelQueries({ queryKey: historyKey }),
  ]);

  if (queryClient.getQueryData(listKey)) {
    queryClient.setQueryData<EPPDelivery[]>(listKey, (list = []) =>
      list.some((current) => current.id === id) ? list.map(merge) : [delivery, ...list],
    );
  } else {
    void queryClient.invalidateQueries({ queryKey: listKey });
  }

  const history = queryClient.getQueryData<InfiniteData<EPPDelivery[]>>(historyKey);
  if (history?.pages.some((page) => page.some((current) => current.id === id))) {
    queryClient.setQueryData<InfiniteData<EPPDelivery[]>>(historyKey, (data) =>
      data && { ...data, pages: data.pages.map((page) => page.map(merge)) },
    );
  } else {
    void queryClient.invalidateQueries({ queryKey: historyKey });
  }
}

/** Responde con lo ya cargado; solo consulta si ahí no aparece ninguna firma del operario. */
export async function hasWorkerSignedBefore(companyId: string, employeeId: string): Promise<boolean> {
  const loaded = queryClient.getQueryData<EPPDelivery[]>(eppKeys.deliveries(companyId));
  if (loaded?.some((delivery) => delivery.employee_id === employeeId && delivery.status === "firmado")) return true;
  return checkWorkerHasSignedBefore(employeeId);
}

/** El enlace dura 60 minutos: se reutiliza durante 50 para no volver a bajar la misma imagen. */
export function getCachedSignatureUrl(path: string): Promise<string> {
  return queryClient.fetchQuery({
    queryKey: ["signature-url", path],
    queryFn: () => getSignatureUrl(path),
    staleTime: 1000 * 60 * 50,
    gcTime: 1000 * 60 * 50,
  });
}

/** Pide ubicación e IP apenas se abre la firma, mientras el operario dibuja. */
export function useSignatureAudit(open: boolean) {
  const audit = useRef<Promise<SignatureAudit> | null>(null);
  useEffect(() => {
    audit.current = open ? collectSignatureAudit() : null;
  }, [open]);
  return audit;
}
