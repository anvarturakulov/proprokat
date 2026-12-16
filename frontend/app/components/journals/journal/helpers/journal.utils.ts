import { DocTableItem, DocumentModel, documentsWithTableItems, DocumentType } from '@/app/interfaces/document.interface';
import { numberValue } from '@/app/service/common/converters';

/** Себестоимость переданных ускун: costTotal строк оборудования, без продажи. */
export function equipmentIssueCost(items: DocTableItem[]): number {
    return items.reduce((sum, row) => {
        if (row.tableType && row.tableType !== 'income') return sum;
        const cost = Number(row.costTotal) || 0;
        if (cost !== 0) return sum + cost;
        return sum + (Number(row.total) || 0);
    }, 0);
}

export const documentTotal = (item: DocumentModel) => {
    // Явно определяем, является ли документ документом с табличной частью
    const hasTableItems = documentsWithTableItems.includes(item.documentType);
    
    // Если это документ с табличной частью И docTableItems загружены
    if (hasTableItems && item.docTableItems?.length) {
        if (item.documentType === DocumentType.TransferToolsToClient) {
            return numberValue(equipmentIssueCost(item.docTableItems));
        }
        // Для ComeProduct берем только элементы с tableType === 'income' (приход готовой продукции)
        let itemsToSum = item.docTableItems;
        if (item.documentType === DocumentType.ComeProduct) {
            itemsToSum = item.docTableItems.filter(row => row.tableType === 'income' || !row.tableType);
        }
        return numberValue(itemsToSum.reduce((summa, row) => summa + (Number(row.total) || 0), 0));
    }
    
    // Для всех остальных случаев используем docValues.total
    // (для документов с табличной частью без загруженных items это будет предвычисленное значение на бэкенде)
    return numberValue(item.docValues?.total || 0);
}

/** Скидка шапки «Пул кирими». В итог кассы не входит. */
export const comeCashDiscount = (item: DocumentModel): number => {
    if (item.documentType !== DocumentType.ComeCashFromClients) return 0;
    const discount = Number(item.docValues?.discount) || 0;
    return discount > 0 ? discount : 0;
}

export const totals = (item: DocumentModel) => {
    let total = item.docValues?.total;
    let count = item.docValues?.count;
    let totalCost = 0;

    if (
        item.documentType === DocumentType.TransferToolsToClient &&
        item.docTableItems?.length
    ) {
        total = equipmentIssueCost(item.docTableItems);
    }

    if (( item.documentType == DocumentType.ComeProduct ||  item.documentType == DocumentType.SaleProd) 
        && item.docTableItems?.length ) {
        // Для ComeProduct берем только элементы с tableType === 'income' (приход готовой продукции)
        let itemsToSum = item.docTableItems;
        if (item.documentType === DocumentType.ComeProduct) {
            itemsToSum = item.docTableItems.filter(row => row.tableType === 'income' || !row.tableType);
        }
        
        let t = itemsToSum.reduce((summa, row) => summa + (Number(row.total) || 0), 0)
        total = t;
        let c = itemsToSum.reduce((count, row) => count + row.count, 0)
        count = c;  
        let cost = itemsToSum.reduce((summa, row) => summa + (Number(row.costTotal) || 0), 0)
        totalCost = cost;
    }

    return {t: total, c:count, cost: totalCost}
}

/** Узатиш и Олиш открываются со всеми документами, остальные журналы — за период. */
export const journalShowsAllDocumentsByDefault = (contentName?: string | null): boolean =>
    contentName === DocumentType.TransferToolsToClient ||
    contentName === DocumentType.ReceiveToolsFromClient;

export const buildJournalDocumentsUrl = (
    contentName: string,
    showAllDocuments: boolean,
    dateStartForUrl: number,
    dateEndForUrl: number,
    enterpriseId?: number | null,
) => {
    if (showAllDocuments) {
        if (!contentName || contentName === 'ALL_DOCUMENTS') {
            return `${process.env.NEXT_PUBLIC_DOMAIN}/api/documents/all/`;
        }
        return `${process.env.NEXT_PUBLIC_DOMAIN}/api/documents/byType/${contentName}`;
    }

    if (contentName === 'ALL_DOCUMENTS') {
        const params = new URLSearchParams();
        params.append('dateStart', dateStartForUrl.toString());
        params.append('dateEnd', dateEndForUrl.toString());
        if (enterpriseId !== undefined && enterpriseId !== null) {
            params.append('enterpriseId', enterpriseId.toString());
        }
        return `${process.env.NEXT_PUBLIC_DOMAIN}/api/documents/byDate?${params}`;
    }

    return buildUrl(contentName, dateStartForUrl, dateEndForUrl, enterpriseId);
};

export const buildUrl = (contentName: string, dateStartForUrl: number, dateEndForUrl: number, enterpriseId?: number | null) => {
    const params = new URLSearchParams();
    
    if (enterpriseId !== undefined && enterpriseId !== null) {
        params.append('enterpriseId', enterpriseId.toString());
    }
    
    if (!contentName) {
        const url = `${process.env.NEXT_PUBLIC_DOMAIN}/api/documents/all/`;
        return params.toString() ? `${url}?${params}` : url;
    }
    
    params.append('documentType', contentName);
    params.append('dateStart', dateStartForUrl.toString());
    params.append('dateEnd', dateEndForUrl.toString());
    
    return `${process.env.NEXT_PUBLIC_DOMAIN}/api/documents/byTypeForDate?${params}`;
}; 