import { ClientToolBatchesService } from "src/clientToolBatches/clientToolBatches.service";
import { TypePartners, TypeReference } from "src/interfaces/reference.interface";
import { Schet, TypeQuery } from "src/interfaces/report.interface";
import { OborotsService } from "src/oborots/oborots.service";
import { query } from "src/reports/querys/query";
import { StocksService } from "src/stocks/stocks.service";

const EPS = 0.0001;

/** Как numberValue на экране: до одного знака. Меньше 0.05 рисуется как 0. */
function shownAmount(value: number): number {
  return Math.round(value * 10) / 10;
}

export type ClientDebitCreditRow = {
  id: number;
  name: string;
  debit: number;
  credit: number;
  hasOpenRental: boolean;
  openRentalQty: number;
};

export type ClientDebitCreditValues = {
  clients: ClientDebitCreditRow[];
  suppliers: ClientDebitCreditRow[];
};

const emptyValues = (): ClientDebitCreditValues => ({
  clients: [],
  suppliers: [],
});

function isPartnerOfType(item: any, partnerType: TypePartners): boolean {
  return (
    item?.typeReference === TypeReference.PARTNERS &&
    item?.refValues?.typePartners === partnerType
  );
}

async function balancesForSchet(
  data: any[],
  schet: Schet,
  partnerType: TypePartners,
  startDate: number,
  endDate: number,
  stocksService: StocksService,
  oborotsService: OborotsService,
  enterpriseId: number | null | undefined,
  rentalQtyByClient: Map<number, number>,
  withRental: boolean,
): Promise<ClientDebitCreditRow[]> {
  const subcontos = await oborotsService.getSubcontosBySchet(
    schet,
    startDate,
    endDate,
    enterpriseId,
  );

  const refsById = new Map<number, any>();
  for (const item of data) {
    const id = Number(item?.id);
    if (Number.isFinite(id) && id > 0) refsById.set(id, item);
  }

  const ids: number[] = [];
  const seen = new Set<number>();
  for (const rawId of subcontos.firstList ?? []) {
    const id = Number(rawId);
    if (!Number.isFinite(id) || id <= 0 || seen.has(id)) continue;
    const ref = refsById.get(id);
    if (ref && !isPartnerOfType(ref, partnerType)) continue;
    seen.add(id);
    ids.push(id);
  }

  const closingAsOf = endDate + 1;
  const rows = await Promise.all(
    ids.map(async (id) => {
      const valueEnd = Number(
        await query(
          schet,
          TypeQuery.KOSUM,
          startDate,
          closingAsOf,
          id,
          null,
          null,
          stocksService,
          oborotsService,
          enterpriseId,
        ),
      );
      const balance = Number.isFinite(valueEnd) ? valueEnd : 0;
      const debit = balance > EPS ? balance : 0;
      const credit = balance < -EPS ? -balance : 0;
      const openRentalQty = withRental ? rentalQtyByClient.get(id) ?? 0 : 0;
      const ref = refsById.get(id);
      return {
        id,
        name: ref?.name ? String(ref.name) : `#${id}`,
        debit,
        credit,
        hasOpenRental: openRentalQty > EPS,
        openRentalQty,
      };
    }),
  );

  const visible = rows.filter(
    (row) =>
      shownAmount(row.debit) !== 0 || shownAmount(row.credit) !== 0,
  );

  visible.sort((a, b) => a.name.localeCompare(b.name, "ru"));

  return visible;
}

export const clientDebitCredit = async (
  data: any,
  startDate: number | null,
  endDate: number | null,
  stocksService: StocksService,
  oborotsService: OborotsService,
  clientToolBatchesService: ClientToolBatchesService | undefined,
  enterpriseId?: number | null,
): Promise<{ reportType: string; values: ClientDebitCreditValues }> => {
  if (!startDate || !endDate) {
    return { reportType: "ClientDebitCredit", values: emptyValues() };
  }

  const references = Array.isArray(data) ? data : [];
  const rentalQtyByClient = new Map<number, number>();

  if (
    clientToolBatchesService &&
    enterpriseId != null &&
    Number(enterpriseId) > 0
  ) {
    const batches = await clientToolBatchesService.findOpenBatches(
      Number(enterpriseId),
    );
    for (const batch of batches) {
      const qty = Number(batch.openQty) || 0;
      if (qty <= EPS) continue;
      const clientId = Number(batch.clientId);
      if (!Number.isFinite(clientId) || clientId <= 0) continue;
      rentalQtyByClient.set(
        clientId,
        (rentalQtyByClient.get(clientId) ?? 0) + qty,
      );
    }
  }

  const [clients, suppliers] = await Promise.all([
    balancesForSchet(
      references,
      Schet.S40,
      TypePartners.CLIENTS,
      startDate,
      endDate,
      stocksService,
      oborotsService,
      enterpriseId,
      rentalQtyByClient,
      true,
    ),
    balancesForSchet(
      references,
      Schet.S60,
      TypePartners.SUPPLIERS,
      startDate,
      endDate,
      stocksService,
      oborotsService,
      enterpriseId,
      rentalQtyByClient,
      false,
    ),
  ]);

  return {
    reportType: "ClientDebitCredit",
    values: { clients, suppliers },
  };
};
