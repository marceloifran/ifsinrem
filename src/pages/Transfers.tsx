import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, QrCode } from "lucide-react";
import AppLayout from "@/components/AppLayout";
import { EmptyState, LoadingRows, Page, PageHeader, Rise, RouteLine, SearchField, Segments, useShortDate, useTx } from "@/components/app/kit";
import { NewTransferDialog } from "@/components/transfers/NewTransferDialog";
import { TransferDetailDialog } from "@/components/transfers/TransferDetailDialog";
import { isDraft, exceptionItemName, isInTransit, needsReview, routeState, TransferStatusLabel } from "@/components/transfers/transferStatus";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import type { Transfer } from "@/types/inventory";
import {
  useOperationalTransfers,
  useInvalidateOperationalData,
} from "@/hooks/useOperationalData";
import { checkRolePermission } from "@/services/permissionService";

export default function Transfers() {
  const navigate = useNavigate();
  const { profile, isAdmin, user } = useAuth();
  const tx = useTx();
  const shortDate = useShortDate();
  const companyId = profile?.company_id;

  const { data: transfers = [], isLoading } = useOperationalTransfers(companyId);
  const refreshOperationalData = useInvalidateOperationalData(companyId);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusTab, setStatusTab] = useState<string>("all");

  // Dialog States
  const [isNewTransferOpen, setIsNewTransferOpen] = useState(false);
  const [selectedTransfer, setSelectedTransfer] = useState<Transfer | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const effectiveRole = profile?.role || (isAdmin ? "admin" : "supervisor");
  const canManageTransfers = isAdmin || profile?.role === "owner" || profile?.role === "admin" || checkRolePermission(effectiveRole, "manage_transfers", companyId);

  const filteredTransfers = useMemo(() => {
    return transfers.filter((trf) => {
      const matchesSearch =
        trf.tracking_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (trf.origin_location_name && trf.origin_location_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (trf.destination_location_name && trf.destination_location_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (trf.remito_number && trf.remito_number.toLowerCase().includes(searchQuery.toLowerCase()));

      if (statusTab === "all") return matchesSearch;
      if (statusTab === "en_transito") return matchesSearch && (trf.status === "en_transito" || trf.status === "despachada");
      if (statusTab === "recibida") return matchesSearch && trf.status === "recibida";
      if (statusTab === "diferencias") return matchesSearch && (trf.status === "recibida_con_diferencias" || trf.has_exceptions);
      if (statusTab === "borrador") return matchesSearch && trf.status === "borrador";

      return matchesSearch;
    });
  }, [transfers, searchQuery, statusTab]);

  const stats = useMemo(() => {
    const inTransit = transfers.filter((t) => t.status === "en_transito" || t.status === "despachada").length;
    const completed = transfers.filter((t) => t.status === "recibida").length;
    const withDiff = transfers.filter((t) => t.status === "recibida_con_diferencias" || t.has_exceptions).length;
    return { inTransit, completed, withDiff };
  }, [transfers]);

  const handleOpenDetail = (trf: Transfer) => {
    setSelectedTransfer(trf);
    setIsDetailOpen(true);
  };

  const drafts = transfers.filter((trf) => trf.status === "borrador").length;
  const title = isLoading
    ? tx("Transferencias", "Transfers")
    : stats.inTransit === 0
      ? tx("No hay envíos en camino", "Nothing on the way")
      : tx(`${stats.inTransit} ${stats.inTransit === 1 ? "envío" : "envíos"} en camino`, `${stats.inTransit} ${stats.inTransit === 1 ? "shipment" : "shipments"} on the way`);

  return (
    <AppLayout>
      <Page>
        <PageHeader
          title={title}
          description={tx("Cada despacho entre sedes, con su QR y las diferencias anotadas al recibir.", "Every dispatch between sites, with its QR code and any difference noted on arrival.")}
          actions={
            <>
              <Button variant="outline" onClick={() => navigate("/recepcion")}>
                <QrCode aria-hidden="true" /> {tx("Recepción QR", "QR reception")}
              </Button>
              {canManageTransfers && (
                <Button onClick={() => setIsNewTransferOpen(true)}>
                  <Plus aria-hidden="true" /> {tx("Nuevo despacho", "New dispatch")}
                </Button>
              )}
            </>
          }
        />

        {isLoading ? (
          <LoadingRows />
        ) : transfers.length === 0 ? (
          <EmptyState
            title={tx("Armá tu primer despacho", "Create your first dispatch")}
            description={tx("Elegís de dónde sale, a dónde llega y qué va. El sistema genera el remito con su QR.", "Pick where it leaves from, where it goes and what it carries. The system creates the waybill with its QR code.")}
            action={canManageTransfers && <Button onClick={() => setIsNewTransferOpen(true)}><Plus aria-hidden="true" /> {tx("Nuevo despacho", "New dispatch")}</Button>}
          />
        ) : (
          <Rise delay={0.08} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Segments
                label={tx("Filtrar envíos", "Filter shipments")}
                value={statusTab}
                onChange={setStatusTab}
                options={[
                  { value: "all", label: tx("Todas", "All"), count: transfers.length },
                  { value: "en_transito", label: tx("En tránsito", "In transit"), count: stats.inTransit },
                  { value: "recibida", label: tx("Recibidas", "Received"), count: stats.completed },
                  { value: "diferencias", label: tx("Con diferencias", "With differences"), count: stats.withDiff },
                  { value: "borrador", label: tx("Borradores", "Drafts"), count: drafts },
                ]}
              />
              <SearchField className="sm:max-w-[320px]" value={searchQuery} onChange={setSearchQuery} placeholder={tx("Código, origen, destino o remito", "Code, origin, destination or waybill")} />
            </div>

            {filteredTransfers.length === 0 ? (
              <EmptyState
                title={statusTab === "borrador" && !searchQuery ? tx("No hay borradores", "No drafts") : tx("Ningún envío coincide", "No shipment matches")}
                description={
                  statusTab === "borrador" && !searchQuery
                    ? tx("Los despachos que dejes a medio cargar van a aparecer acá.", "Dispatches you leave unfinished will show up here.")
                    : tx("Probá con otro código o cambiá el filtro.", "Try another code or change the filter.")
                }
              />
            ) : (
              <ul>
                {filteredTransfers.map((trf) => (
                  <li key={trf.id} className="grid items-center gap-x-12 gap-y-6 border-b border-landing-line py-7 last:border-b-0 lg:grid-cols-[minmax(0,1fr)_auto]">
                    <div className="flex min-w-0 flex-col gap-5">
                      <div className="flex flex-wrap items-center gap-x-[18px] gap-y-1.5">
                        <h2 className="text-[17px] font-semibold tracking-[-0.02em]">{trf.tracking_code}</h2>
                        <TransferStatusLabel transfer={trf} />
                        {trf.remito_number && <span className="text-sm text-landing-muted">{tx("Remito", "Waybill")} {trf.remito_number}</span>}
                      </div>
                      <RouteLine from={trf.origin_location_name || "-"} to={trf.destination_location_name || "-"} state={routeState(trf)} />
                      {trf.exceptions?.map((exception) => (
                        <p key={exception.id} className="text-[15px] text-landing-warn">
                          {tx(
                            `${exceptionItemName(trf, exception)}: salieron ${exception.declared_qty}, llegaron ${exception.actual_qty}.`,
                            `${exceptionItemName(trf, exception)}: ${exception.declared_qty} sent, ${exception.actual_qty} received.`,
                          )}
                        </p>
                      ))}
                      <p className="text-sm text-landing-muted">
                        {[
                          trf.dispatched_at ? tx(`Despachado el ${shortDate(trf.dispatched_at)}`, `Dispatched ${shortDate(trf.dispatched_at)}`) : tx(`Creado el ${shortDate(trf.created_at)}`, `Created ${shortDate(trf.created_at)}`),
                          trf.transport_carrier,
                          tx(`${trf.items?.length || 0} ${trf.items?.length === 1 ? "ítem" : "ítems"}, ${isDraft(trf) ? trf.items?.reduce((sum, item) => sum + item.requested_qty, 0) || 0 : trf.total_units_dispatched || 0} unidades`, `${trf.items?.length || 0} ${trf.items?.length === 1 ? "item" : "items"}, ${isDraft(trf) ? trf.items?.reduce((sum, item) => sum + item.requested_qty, 0) || 0 : trf.total_units_dispatched || 0} units`),
                        ].filter(Boolean).join(". ")}.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" size="sm" onClick={() => handleOpenDetail(trf)}>{tx("Detalle y QR", "Details and QR")}</Button>
                      {isDraft(trf) && canManageTransfers && <Button size="sm" onClick={() => handleOpenDetail(trf)}>{tx("Despachar", "Dispatch")}</Button>}
                      {isInTransit(trf) && <Button size="sm" onClick={() => navigate(`/recepcion/${trf.tracking_code}`)}>{tx("Recibir", "Receive")}</Button>}
                      {needsReview(trf) && <Button size="sm" onClick={() => handleOpenDetail(trf)}>{tx("Revisar", "Review")}</Button>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Rise>
        )}
      </Page>

      {companyId && (
        <NewTransferDialog
          open={isNewTransferOpen}
          onOpenChange={setIsNewTransferOpen}
          companyId={companyId}
          userId={user?.id}
          onTransferCreated={(created) => {
            refreshOperationalData();
            handleOpenDetail(created);
          }}
        />
      )}

      <TransferDetailDialog
        transfer={selectedTransfer}
        open={isDetailOpen}
        onOpenChange={setIsDetailOpen}
        onRefresh={refreshOperationalData}
      />
    </AppLayout>
  );
}
