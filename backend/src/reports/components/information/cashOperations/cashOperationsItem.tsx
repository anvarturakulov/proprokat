import { Schet, TypeQuery } from 'src/interfaces/report.interface';
import { TypeSECTION } from 'src/interfaces/reference.interface';
import { EntriesService } from 'src/entries/entries.service';
import { query } from 'src/reports/querys/query';
import { OborotsService } from 'src/oborots/oborots.service';
import { StocksService } from 'src/stocks/stocks.service';
import { ReferencesService } from 'src/references/references.service';

export const cashOperationsItem = async ( 
  startDate: number | null,
  endDate: number | null,
  currentSectionId: number | null, 
  title: string, 
  entriesService: EntriesService,
  stocksService: StocksService,
  oborotsService: OborotsService,
  referencesService: ReferencesService,
  enterpriseId?: number | null
) => {

  // Новая логика: получить справочник и проверить isForeign
  let isUsdStorage = false;
  let isBankStorage = false;
  if (currentSectionId !== null) {
    try {
      const reference = await referencesService.getReferenceById(currentSectionId);
      if (reference?.refValues?.isForeign === true) {
        isUsdStorage = true;
      }
      if (reference?.refValues?.typeSection === TypeSECTION.BANK) {
        isBankStorage = true;
      }
    } catch (error) {
      // Если справочник не найден, оставляем isUsdStorage = false
      console.error(`Ошибка при получении справочника ${currentSectionId}:`, error);
    }
  }
  const promises = [
    query(Schet.S50, !isUsdStorage ? TypeQuery.POSUM : TypeQuery.POUSD, startDate, endDate, currentSectionId, null, null, stocksService, oborotsService, enterpriseId), // POSUM
    query(Schet.S50, !isUsdStorage ? TypeQuery.KOSUM : TypeQuery.KOUSD, startDate, endDate, currentSectionId, null, null, stocksService, oborotsService, enterpriseId), // KOSUM
  ];
  if (isBankStorage && !isUsdStorage) {
    promises.push(
      query(Schet.S51, TypeQuery.POSUM, startDate, endDate, currentSectionId, null, null, stocksService, oborotsService, enterpriseId),
      query(Schet.S51, TypeQuery.KOSUM, startDate, endDate, currentSectionId, null, null, stocksService, oborotsService, enterpriseId),
    );
  }

  const settled = await Promise.all(promises);
  const POSUM = settled[0] + (isBankStorage && !isUsdStorage ? settled[2] : 0);
  const KOSUM = settled[1] + (isBankStorage && !isUsdStorage ? settled[3] : 0);

  const results = await entriesService.getAllEntriesBySchet({ 
    startDate, 
    endDate, 
    schet: Schet.S50, 
    firstSubcontoId: currentSectionId,
    secondSubcontoId: null,
    thirdSubcontoId: null,
    enterpriseId: enterpriseId,
    includeDocumentUser: true,
  });
  if (isBankStorage) {
    const bankResults = await entriesService.getAllEntriesBySchet({
      startDate,
      endDate,
      schet: Schet.S51,
      firstSubcontoId: currentSectionId,
      secondSubcontoId: null,
      thirdSubcontoId: null,
      enterpriseId: enterpriseId,
      includeDocumentUser: true,
    });
    results.push(...bankResults);
  }

  return {
    section: title,
    startBalans: POSUM,
    endBalans: KOSUM,
    sectionId: currentSectionId,
    results: results
  };
};