import { useLang } from '@/app/i18n/LanguageProvider';
import { t } from '@/app/i18n/t';
import React, { memo } from 'react';
import cn from 'classnames';
import TrashIco from '../ico/trash.svg';
import CartIco from '../ico/cart.svg';
import { InputInTable } from '../../inputs/inputInTable/inputInTable';
import { TypeReference } from '@/app/interfaces/reference.interface';
import { DocTableItem, TypeDocumentByComeOut } from '@/app/interfaces/document.interface';
import { useAllReferences } from '@/app/components/lists/referencesList/hooks/useReferencesData';
import { useAppContext } from '@/app/context/app.context';
import { useGlobalStockManagement } from '@/app/context/websocket.context';
import styles from '../docTableCatalog.module.css';  
import { InputInTableForNumbers } from '../../inputs/inputInTableForNumbers/inputInTableForNumbers';
import { DocumentType, DocSTATUS, documentsWithOwnPrice, shouldComeProductHaveEditablePrice, isReceiveToolsDocument } from '@/app/interfaces/document.interface';
import { numberValue, formatNumberForDisplay } from '@/app/service/common/converters';
import {
  getReceiveToolsReturnDateTime,
  receiveClientLineAmounts,
} from '@/app/service/documents/receiveToolsRent';
import { getStorageIdForDocument } from '@/app/service/documents/getStorageIdForDocument';
import { getSchetForDocumentRow } from '@/app/service/documents/getSchetForDocumentRow';
import { UserRoles } from '@/app/interfaces/user.interface';

interface TableRowProps {
  item: DocTableItem;
  index: number;
  /** Индекс строки в полном `currentDocument.docTableItems` (если не задан — используется `index`). */
  documentRowIndex?: number;
  typeReference: TypeReference;
  tableState: {
    showBalance: boolean;
    hasWorkers: boolean;
    documentIsSaleType: boolean;
    hasCommentInTable: boolean;
  };
  typeDocumentByComeOut: TypeDocumentByComeOut
  onDelete: (index: number) => void;
  onLoadBalance: (index: number) => void;
  onSubscribe?: (analiticId: number) => void;
  onUnsubscribe?: (analiticId: number) => void;
  onOpenCatalogForRow?: (documentRowIndex: number) => void;
  onCopyToBrak?: () => void;
  onCopyToSale?: () => void;
  copyRemainQty?: number;
}

const TableRow = memo<TableRowProps>(({ 
  item,
  index,
  documentRowIndex,
  typeReference,
  tableState,
  typeDocumentByComeOut,
  onDelete,
  onLoadBalance,
  onSubscribe,
  onUnsubscribe,
  onOpenCatalogForRow,
  onCopyToBrak,
  onCopyToSale,
  copyRemainQty,
}) => { useLang();
  const effectiveDocIndex = documentRowIndex !== undefined ? documentRowIndex : index;
  const { showBalance, hasWorkers, documentIsSaleType, hasCommentInTable } = tableState;
  const { mainData } = useAppContext();
  const { user } = mainData.users;
  const { currentDocument } = mainData.document;
  const token = user?.token;
  const isClientToolsIssue =
    currentDocument?.documentType === DocumentType.TransferToolsToClient ||
    currentDocument?.documentType === DocumentType.OrderToolsToClient;
  const isSubleaseTransfer =
    currentDocument?.documentType === DocumentType.TransferSubleaseToolsToClient;
  const isToolsTransferDoc = isClientToolsIssue || isSubleaseTransfer;
  const isClientReceive =
    currentDocument?.documentType === DocumentType.ReceiveToolsFromClient;
  const isReceiveToolsFromClient = isReceiveToolsDocument(
    currentDocument?.documentType,
  );
  const isReturnTovarFromClient =
    currentDocument?.documentType === DocumentType.ReturnTovarFromClient;
  const isLeaveMaterial =
    currentDocument?.documentType === DocumentType.LeaveMaterial;
  const isLeaveHalfstuff =
    currentDocument?.documentType === DocumentType.LeaveHalfstuff;
  const showOrderFillHints = isLeaveMaterial || isLeaveHalfstuff;
  const plannedCount =
    item.plannedCount != null && Number.isFinite(Number(item.plannedCount))
      ? Number(item.plannedCount)
      : null;
  const rowCount = Number(item.count) || 0;
  const isReturnRow =
    isReceiveToolsFromClient &&
    (item.tableType === 'return' || !item.tableType);
  
  const isSaleRow =
    isReceiveToolsFromClient && item.tableType === 'sale';
  const isTovarRow =
    isReceiveToolsFromClient && item.tableType === 'tovar';

  // Определяем, должно ли поле цены быть заблокировано
  const isPriceDisabled = Boolean(
    !isSaleRow &&
      !isTovarRow &&
      currentDocument?.documentType &&
      !documentsWithOwnPrice.includes(currentDocument.documentType) &&
      !(
        currentDocument.documentType === DocumentType.ComeProduct &&
        shouldComeProductHaveEditablePrice(currentDocument.date)
      ),
  );

  // Получаем все референсы для поиска товара по analiticId
  const { data: references } = useAllReferences(token);

  // Получаем данные остатков
  const { getStock } = useGlobalStockManagement();
  const { mainData: contextData } = useAppContext();
  
  // Используем ту же логику, что и в docTableCatalog.tsx
  const storageId = getStorageIdForDocument(
    contextData.document.currentDocument.documentType, 
    contextData.document.currentDocument?.docValues?.senderId, 
    contextData.document.currentDocument?.docValues?.receiverId
  );
	const warehouseId = storageId || 20125;

  const product = references?.find((ref: any) => ref.id === item.analiticId);
  const receiveReturnDateTime =
    isReceiveToolsFromClient && currentDocument
      ? getReceiveToolsReturnDateTime(currentDocument)
      : 0;
  const settlementMs = Number(item.settlementDate) || 0;
  const clientLine =
    isClientReceive && isReturnRow && item.tariffIsDaily
      ? receiveClientLineAmounts(item, receiveReturnDateTime)
      : null;

  // Определяем счет на основе типа документа, типа ТМЗ и типа строки
  const documentType = contextData.document.currentDocument.documentType;
  const schet = getSchetForDocumentRow(
    documentType as DocumentType,
    product?.refValues?.typeTMZ,
    item.tableType,
  );
  
  // Мемоизируем вызов getStock для предотвращения лишних вызовов
  const stockData = React.useMemo(() => {
    return getStock(schet, `${warehouseId}:${item.analiticId}`);
  }, [getStock, schet, warehouseId, item.analiticId]);
  
  // Отладочная информация для диагностики проблемы с остатками (без зависимости от stockData)
  React.useEffect(() => {
    console.log(`🔍 TableRow для товара ${item.analiticId}:`, {
      warehouseId,
      schet,
      stockKey: `${warehouseId}:${item.analiticId}`,
      documentType: contextData.document.currentDocument.documentType,
      senderId: contextData.document.currentDocument?.docValues?.senderId,
      receiverId: contextData.document.currentDocument?.docValues?.receiverId,
      itemCount: item.count,
      tableType: item.tableType
    });
  }, [item.analiticId, warehouseId, schet, item.count, contextData.document.currentDocument.documentType, item.tableType]);
  
  React.useEffect(() => {
    // Передаем analiticId и tableType для правильного определения счета
    if (typeof onSubscribe === 'function' && onSubscribe.length > 1) {
      // Если функция принимает 2 параметра (новая версия)
      (onSubscribe as any)(item.analiticId, item.tableType);
    } else {
      // Если функция принимает 1 параметр (старая версия)
      onSubscribe?.(item.analiticId);
    }
    
    return () => {
      if (typeof onUnsubscribe === 'function' && onUnsubscribe.length > 1) {
        // Если функция принимает 2 параметра (новая версия)
        (onUnsubscribe as any)(item.analiticId, item.tableType);
      } else {
        // Если функция принимает 1 параметр (старая версия)
        onUnsubscribe?.(item.analiticId);
      }
    };
  }, [item.analiticId, item.tableType]); // Убираем onSubscribe и onUnsubscribe из зависимостей

  const [imageFailed, setImageFailed] = React.useState(false);

  React.useEffect(() => {
    setImageFailed(false);
  }, [product?.refValues?.imagePath]);

  const renderProductImage = () => {
    if (!product?.refValues?.imagePath || imageFailed) {
      return (
        <div className={styles.imagePlaceholder}>
          📦
        </div>
      );
    }

    return (
      <img 
        src={`${process.env.NEXT_PUBLIC_DOMAIN}/api/upload/image/${product.refValues.imagePath}`}
        alt={product.name}
        className={styles.productImageThumb}
        onError={() => setImageFailed(true)}
      />
    );
  };

  const canReplaceNomenclature =
    !!onOpenCatalogForRow &&
    currentDocument?.docStatus === DocSTATUS.OPEN;

  const canCopyFromReturn =
    isReturnRow &&
    currentDocument?.docStatus === DocSTATUS.OPEN &&
    !!onCopyToBrak &&
    !!onCopyToSale &&
    (copyRemainQty ?? 0) > 0;

  // Не затираем fill-balance нулём из WS: предпочитаем ненулевой live, иначе balance строки
  const liveQty =
    stockData?.totalQuantity != null && Number.isFinite(Number(stockData.totalQuantity))
      ? Number(stockData.totalQuantity)
      : null;
  const rowBalance = Number(item.balance) || 0;
  const displayBalance =
    liveQty != null && liveQty > 0
      ? liveQty
      : rowBalance > 0
        ? rowBalance
        : liveQty ?? 0;
  const isOrderFillNoStock =
    showOrderFillHints &&
    plannedCount != null &&
    plannedCount > 0 &&
    displayBalance <= 0;
  const isOrderFillCapped =
    showOrderFillHints &&
    plannedCount != null &&
    plannedCount > rowCount &&
    rowCount > 0;
  const unit = product?.refValues?.unit || 'шт';

  const renderProductInfo = (typeDocumentByComeOut: TypeDocumentByComeOut) => {
    return (
      <div className={styles.productInfo}>
        {canReplaceNomenclature && (
          <div
            className={styles.icoCatalog}
            onClick={() => onOpenCatalogForRow!(effectiveDocIndex)}
            title={t("Номенклатурани алмаштириш")}
            role="button"
          >
            <CartIco />
          </div>
        )}
        <div className={styles.rowNumber}>#{index + 1}</div>
        {!isReceiveToolsFromClient && (
          <div className={styles.productImageContainer}>
            {renderProductImage()}
          </div>
        )}
        <div className={styles.productDetails}>
          <div className={cn(canCopyFromReturn && styles.productHoverZone)}>
            <div className={styles.productNameWrap}>
              <div className={styles.productName}>
                {product?.name || t("Товар ID: {{v0}}", { v0: item.analiticId })}
                {isLeaveMaterial && (
                  <span className={styles.costPriceInName}>
                    {t(" (колдик: {{v0}} {{v1}})", { v0: formatNumberForDisplay(displayBalance), v1: unit })}
                  </span>
                )}
                {!showOrderFillHints && !isReceiveToolsFromClient && (
                  <>
                    <span className={styles.costPriceInName}>{t("( т: {{v0}}", { v0: numberValue(item.costPrice) })}</span>
                    <span className={styles.costPriceInName}>{t(" т.с: {{v0}})", { v0: numberValue(item.costTotal) })}</span>
                  </>
                )}
              </div>
              {isReceiveToolsFromClient && !showOrderFillHints && (
                <div className={styles.costPriceNextLine}>
                  <span className={cn(styles.costPriceInName, styles.costPriceInNameCompact)}>{t("( т: {{v0}}", { v0: numberValue(item.costPrice) })}</span>
                  <span className={cn(styles.costPriceInName, styles.costPriceInNameCompact)}>{t(" т.с: {{v0}})", { v0: numberValue(item.costTotal) })}</span>
                </div>
              )}
            </div>
            {((!isReceiveToolsFromClient && product?.article) || canCopyFromReturn) && (
              <div className={styles.productSecondaryRow}>
                {!isReceiveToolsFromClient && product?.article && (
                  <div className={styles.productArticle}>{t("Артикул:")} {product.article}</div>
                )}
                {canCopyFromReturn && (
                  <div className={styles.copyActionsHover}>
                    <button
                      type="button"
                      className={styles.copyActionBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopyToBrak?.();
                      }}
                      title={t("Бракга кўчириш")}
                    >
                      {t("→ Брак")}
                    </button>
                    <button
                      type="button"
                      className={styles.copyActionBtn}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopyToSale?.();
                      }}
                      title={t("Мижозга сотишга кўчириш")}
                    >
                      {t("→ Сотиш")}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
          {stockData && (
            <div className={styles.stockInfo}>
              <div className={styles.stockQuantity}>
                {t("Колдик:")} {formatNumberForDisplay(stockData.totalQuantity)} {product?.refValues?.unit || t("шт")}
                {stockData.totalQuantity > 0 && (
                  <span className={styles.available}> {t("(бўш:")} {formatNumberForDisplay(stockData.totalQuantity)} {product?.refValues?.unit || t("шт")})</span>
                )}
              </div>
              {/* Индикация состояния остатков */}
              {item.count && item.count > 0 && typeDocumentByComeOut === 'out' && currentDocument?.documentType !== DocumentType.OrderToolsToClient && (
                <div className={cn(
                  styles.stockStatus,
                  // Проверяем превышение относительно общего количества товара
                  item.count > stockData.totalQuantity ? styles.stockError : 
                  styles.stockSuccess
                )}>
                  <span className={styles.stockIcon}>
                    {item.count > stockData.totalQuantity ? '⚠️' : '✅'}
                  </span>
                  {item.count > stockData.totalQuantity ? 
                    t("Зиёд булаяпти {{v0}}", { v0: formatNumberForDisplay(item.count - stockData.totalQuantity) }) :
                    t("Мавжуд: {{v0}}", { v0: formatNumberForDisplay(stockData.totalQuantity - item.count) })
                  }
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      key={effectiveDocIndex}
      className={cn(
        styles.box,
        isClientToolsIssue && styles.boxClientToolsIssue,
        isReceiveToolsFromClient && styles.boxReceiveTools,
        isClientReceive && styles.boxReceiveToolsClient,
        isReturnRow && styles.boxReceiveReturnDate,
        isReturnTovarFromClient && styles.boxReturnTovar,
        isOrderFillNoStock && styles.leaveMaterialNoStockRow,
        isOrderFillCapped && styles.leaveMaterialCappedRow,
      )}
    >
      {/* Информация о товаре: номер строки, изображение, название, остатки */}
      {renderProductInfo(typeDocumentByComeOut)}

      {isReceiveToolsFromClient && (
        <div className={styles.totalField}>
          {isTovarRow
            ? formatNumberForDisplay(displayBalance)
            : item.settlementDate && Number.isFinite(Number(item.settlementDate))
              ? new Date(Number(item.settlementDate)).toLocaleString('ru-RU')
              : '—'}
        </div>
      )}

      {isReturnRow && (
        <div className={styles.totalField}>
          {receiveReturnDateTime > 0
            ? new Date(receiveReturnDateTime).toLocaleString('ru-RU')
            : '—'}
        </div>
      )}
      
      <div className={styles.countWithPlanHint}>
        {isReturnTovarFromClient ? (
          <div className={styles.priceField}>
            <span className={styles.priceFieldLabel}>{t("Миқдор")}</span>
            <InputInTableForNumbers nameControl='count' type='number' itemIndexInTable={effectiveDocIndex} />
          </div>
        ) : (
          <InputInTableForNumbers nameControl='count' type='number' itemIndexInTable={effectiveDocIndex} />
        )}
        {isOrderFillNoStock && (
          <div className={styles.leaveMaterialPlanHint} title={t("Нет остатка на складе")}>
            {t("нет остатка (план:")} {formatNumberForDisplay(plannedCount!)})
          </div>
        )}
        {isOrderFillCapped && (
          <div className={styles.leaveMaterialPlanHint} title={t("Количество урезано по остатку")}>
            {t("план:")} {formatNumberForDisplay(plannedCount!)} → {formatNumberForDisplay(rowCount)}
          </div>
        )}
      </div>
      {isClientToolsIssue && (
        <>
          <InputInTableForNumbers nameControl='dailyTariff' type='number' itemIndexInTable={effectiveDocIndex} />
          {item.toolCategory === 'ELECTRIC' ? (
            <InputInTableForNumbers nameControl='hourlyTariff' type='number' itemIndexInTable={effectiveDocIndex} />
          ) : (
            <div className={styles.totalField}>—</div>
          )}
          <div className={styles.totalField}>
            {numberValue(item.dailyRent ?? 0)} {t("/ кун")}
          </div>
        </>
      )}
      {isSubleaseTransfer && (
        <>
          <InputInTableForNumbers nameControl='hourlyTariff' type='number' itemIndexInTable={effectiveDocIndex} />
          <div className={styles.totalField}>
            {numberValue(item.dailyRent ?? 0)} {t("/ кун")}
          </div>
        </>
      )}
      {isReceiveToolsFromClient && (
        <>
          {isReturnRow ? (
            <>
              <InputInTableForNumbers
                nameControl="rentHours"
                type="number"
                itemIndexInTable={effectiveDocIndex}
                disabled={
                  isClientReceive &&
                  item.tariffIsDaily === true &&
                  settlementMs > 0 &&
                  receiveReturnDateTime > 0
                }
              />
              {isClientReceive ? (
                <>
                  <InputInTableForNumbers nameControl="dailyTariff" type="number" itemIndexInTable={effectiveDocIndex} />
                  <div className={styles.totalField}>
                    {clientLine ? clientLine.billedHours : '—'}
                  </div>
                  <InputInTableForNumbers nameControl="hourlyTariff" type="number" itemIndexInTable={effectiveDocIndex} />
                </>
              ) : (
                <InputInTableForNumbers nameControl="hourlyTariff" type="number" itemIndexInTable={effectiveDocIndex} />
              )}
              <div className={styles.totalField}>
                {numberValue(clientLine ? clientLine.unitRent : (item.rentSum ?? 0))}
              </div>
            </>
          ) : (
            <>
              <div className={styles.totalField}>—</div>
              <div className={styles.totalField}>—</div>
              <div className={styles.totalField}>—</div>
              {isClientReceive && (
                <>
                  <div className={styles.totalField}>—</div>
                  <div className={styles.totalField}>—</div>
                </>
              )}
            </>
          )}
        </>
      )}

      {!isToolsTransferDoc && (
        <>
          {isReturnTovarFromClient && (
            <div className={styles.priceField}>
              <span className={styles.priceFieldLabel}>{t("Таннарх")}</span>
              <InputInTableForNumbers
                nameControl="costPrice"
                type="number"
                itemIndexInTable={effectiveDocIndex}
              />
            </div>
          )}
          {isReturnRow ? (
            <>
              <InputInTableForNumbers
                nameControl="price"
                type="number"
                itemIndexInTable={effectiveDocIndex}
              />
              <div className={styles.totalField}>
                {numberValue(clientLine ? clientLine.total : (item.total ?? 0))}
              </div>
            </>
          ) : (
            <>
              {isReturnTovarFromClient ? (
                <div className={styles.priceField}>
                  <span className={styles.priceFieldLabel}>{t("Сотиш нархи")}</span>
                  <InputInTableForNumbers
                    nameControl="price"
                    type="number"
                    itemIndexInTable={effectiveDocIndex}
                  />
                </div>
              ) : (
                <InputInTableForNumbers 
                  nameControl='price' 
                  type='number' 
                  itemIndexInTable={effectiveDocIndex} 
                  disabled={isPriceDisabled ? true : undefined}
                />
              )}
              
              {isPriceDisabled && !isReturnTovarFromClient ? (
                <div className={styles.totalField}>
                  {numberValue(item.total)}{isReceiveToolsFromClient ? '' : ` ${t("сум")}`}
                </div>
              ) : isReturnTovarFromClient ? (
                <div className={styles.priceField}>
                  <span className={styles.priceFieldLabel}>{t("Сотиш суммаси")}</span>
                  <InputInTableForNumbers
                    nameControl="total"
                    type="number"
                    itemIndexInTable={effectiveDocIndex}
                  />
                </div>
              ) : (
                <InputInTableForNumbers
                  nameControl='total'
                  type='number'
                  itemIndexInTable={effectiveDocIndex}
                  className={styles.totalField}
                />
              )}
            </>
          )}
        </>
      )}
      
      <div
        className={styles.ico}
        onClick={() => {
          const productName = product?.name || `Товар ID: ${item.analiticId}`;
          if (window.confirm(t("Удалить \"{{v0}}\" Товарни хужжатдан учрайми?", { v0: productName }))) {
            onDelete(effectiveDocIndex);
          }
        }}
        title={t("Товарни учириш")}
      >
        <TrashIco />
      </div>
    </div>
  );
});

TableRow.displayName = 'TableRow';

export default TableRow; 