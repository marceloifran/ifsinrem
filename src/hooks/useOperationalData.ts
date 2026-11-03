import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getLocations } from "@/services/locationService";
import { getLocationStock, getMovementsLog } from "@/services/inventoryService";
import { getActiveExceptions, getTransfers } from "@/services/transferService";
import type { TransferStatus } from "@/types/inventory";

export const operationalKeys = {
  all: ["operational"] as const,
  company: (companyId: string) => [...operationalKeys.all, companyId] as const,
  locations: (companyId: string) => [...operationalKeys.company(companyId), "locations"] as const,
  stock: (companyId: string) => [...operationalKeys.company(companyId), "stock"] as const,
  transfers: (companyId: string, status?: TransferStatus) =>
    [...operationalKeys.company(companyId), "transfers", status ?? "all"] as const,
  exceptions: (companyId: string) => [...operationalKeys.company(companyId), "exceptions"] as const,
  movements: (companyId: string, limit: number) =>
    [...operationalKeys.company(companyId), "movements", limit] as const,
};

const queryOptions = {
  staleTime: 5 * 60 * 1000,
  gcTime: 30 * 60 * 1000,
  retry: false,
};

export function useOperationalLocations(companyId: string | undefined) {
  return useQuery({
    queryKey: operationalKeys.locations(companyId ?? ""),
    queryFn: () => getLocations(companyId!),
    enabled: !!companyId,
    ...queryOptions,
  });
}

export function useOperationalStock(companyId: string | undefined) {
  return useQuery({
    queryKey: operationalKeys.stock(companyId ?? ""),
    queryFn: () => getLocationStock(companyId!),
    enabled: !!companyId,
    ...queryOptions,
  });
}

export function useOperationalTransfers(
  companyId: string | undefined,
  status?: TransferStatus,
) {
  return useQuery({
    queryKey: operationalKeys.transfers(companyId ?? "", status),
    queryFn: () => getTransfers(companyId!, status),
    enabled: !!companyId,
    ...queryOptions,
  });
}

export function useOperationalExceptions(companyId: string | undefined) {
  return useQuery({
    queryKey: operationalKeys.exceptions(companyId ?? ""),
    queryFn: () => getActiveExceptions(companyId!),
    enabled: !!companyId,
    ...queryOptions,
  });
}

export function useOperationalMovements(
  companyId: string | undefined,
  limit: number,
) {
  return useQuery({
    queryKey: operationalKeys.movements(companyId ?? "", limit),
    queryFn: () => getMovementsLog(companyId!, limit),
    enabled: !!companyId,
    ...queryOptions,
  });
}

export function useInvalidateOperationalData(companyId: string | undefined) {
  const queryClient = useQueryClient();
  return useCallback(
    () => companyId
      ? queryClient.invalidateQueries({ queryKey: operationalKeys.company(companyId) })
      : Promise.resolve(),
    [companyId, queryClient],
  );
}
