import { read, utils } from 'xlsx';
import { assertXlsxFileSize } from '@/app/service/common/assertXlsxFileSize';
import axios from 'axios';
import { getNgrokBypassHeaders, withApiDomain } from '@/app/service/common/getApiDomain';
import { DocTableItem } from '@/app/interfaces/document.interface';
import { ToolCategory } from '@/app/interfaces/reference.interface';
import { mutate } from 'swr';
import { REFERENCE_URLS } from '@/app/components/lists/referencesList/constants';

export interface ComeToolsImportLine {
    analiticId: number;
    name: string;
    count: number;
    price: number;
    total: number;
}

export interface ComeToolsImportResult {
    created: number;
    matched: number;
    tariffsWritten: number;
    lines: ComeToolsImportLine[];
    skipped: { name: string; reason: string }[];
    warnings: string[];
    errors: string[];
}

interface ParsedComeToolsRow {
    name: string;
    toolCategory: ToolCategory;
    count: number;
    dailyPrice: number;
    hourlyPrice: number;
    costPrice: number;
}

function cellStr(value: unknown): string {
    if (value == null || value === '') return '';
    return String(value).trim().replace(/\s+/g, ' ');
}

function cellNum(value: unknown): number {
    if (value == null || value === '') return 0;
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    let text = String(value).replace(/[\s\u00a0]/g, '');
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(text)) text = text.replace(/,/g, '');
    else text = text.replace(',', '.');
    const n = Number(text);
    return Number.isFinite(n) ? n : 0;
}

function readFileAsArrayBuffer(file: File): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
        reader.readAsArrayBuffer(file);
    });
}

function sheetCategory(sheetName: string): ToolCategory {
    const name = sheetName.toLowerCase();
    if (name.includes('электро') || name.includes('electric')) {
        return ToolCategory.ELECTRIC;
    }
    return ToolCategory.CONSTRUCTION;
}

function findHeaderRow(matrix: unknown[][]): number {
    for (let i = 0; i < Math.min(matrix.length, 15); i++) {
        const row = matrix[i] || [];
        const name = cellStr(row[1]).toLowerCase();
        const total = cellStr(row[2]).toLowerCase();
        if (name.includes('наименование') && total.includes('всего')) return i;
    }
    return 4;
}

export async function parseComeToolsWorkbook(file: File): Promise<ParsedComeToolsRow[]> {
    assertXlsxFileSize(file);
    const buffer = await readFileAsArrayBuffer(file);
    const workbook = read(buffer, { type: 'array' });
    if (!workbook.SheetNames.length) {
        throw new Error('В файле нет листов');
    }

    const rows: ParsedComeToolsRow[] = [];
    for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const matrix = utils.sheet_to_json(sheet, {
            header: 1,
            defval: null,
            raw: true,
        }) as unknown[][];
        const headerRow = findHeaderRow(matrix);
        const toolCategory = sheetCategory(sheetName);
        for (let i = headerRow + 1; i < matrix.length; i++) {
            const row = matrix[i];
            if (!row) continue;
            const name = cellStr(row[1]);
            if (!name || name.toLowerCase() === 'наименование инвентаря') continue;
            const count = cellNum(row[2]);
            const dailyPrice = cellNum(row[7]);
            const hourlyPrice = cellNum(row[8]);
            const costPrice = cellNum(row[9]);
            if (count <= 0 && dailyPrice <= 0 && hourlyPrice <= 0 && costPrice <= 0) continue;
            rows.push({ name, toolCategory, count, dailyPrice, hourlyPrice, costPrice });
        }
    }

    if (!rows.length) {
        throw new Error('В файле нет заполненных строк инструментов');
    }
    return rows;
}

export function mergeComeToolsLines(
    existing: DocTableItem[],
    incoming: ComeToolsImportLine[],
): DocTableItem[] {
    const next = (existing || []).map((item) => ({ ...item }));
    const indexById = new Map<number, number>();
    next.forEach((item, index) => {
        if (item.analiticId > 0 && !indexById.has(item.analiticId)) {
            indexById.set(item.analiticId, index);
        }
    });

    for (const line of incoming) {
        const row: DocTableItem = {
            analiticId: line.analiticId,
            count: line.count,
            price: line.price,
            total: line.total,
            balance: 0,
            costPrice: 0,
            costTotal: 0,
        };
        const index = indexById.get(line.analiticId);
        if (index == null) {
            indexById.set(line.analiticId, next.length);
            next.push(row);
        } else {
            next[index] = {
                ...next[index],
                count: row.count,
                price: row.price,
                total: row.total,
                costPrice: 0,
                costTotal: 0,
            };
        }
    }
    return next;
}

function listNames(items: { name: string }[], limit = 12): string {
    const names = items.map((item) => item.name);
    if (names.length <= limit) return names.join(', ');
    return `${names.slice(0, limit).join(', ')} и ещё ${names.length - limit}`;
}

export function formatComeToolsImportMessage(result: ComeToolsImportResult): string {
    const parts = [
        `Создано карточек: ${result.created}`,
        `Уже были: ${result.matched}`,
        `Тарифов с 01.01.2026: ${result.tariffsWritten}`,
        `В документ: ${result.lines.length}`,
    ];
    const noCost = result.skipped.filter((item) => item.reason === 'нет себестоимости');
    const noQty = result.skipped.filter((item) => item.reason.startsWith('количество 0'));
    const otherSkipped = result.skipped.filter(
        (item) => item.reason !== 'нет себестоимости' && !item.reason.startsWith('количество 0'),
    );
    if (noCost.length) {
        parts.push(`Без себестоимости (в документ не попали): ${listNames(noCost)}`);
    }
    if (noQty.length) {
        parts.push(`Без количества: ${listNames(noQty)}`);
    }
    if (otherSkipped.length) {
        parts.push(`Пропущено: ${otherSkipped.map((item) => `${item.name} (${item.reason})`).slice(0, 12).join('; ')}`);
    }
    if (result.warnings.length) {
        parts.push(`Проверьте цены: ${result.warnings.slice(0, 8).join('; ')}`);
    }
    if (result.errors.length) {
        parts.push(`Ошибки: ${result.errors.slice(0, 8).join('; ')}`);
    }
    return parts.join('. ');
}

export interface ClearComeToolsImportResult {
    deleted: number;
    deletedIds: number[];
    blocked: string[];
}

export function dropClearedComeToolsLines(
    existing: DocTableItem[],
    deletedIds: number[],
): DocTableItem[] {
    const removed = new Set(deletedIds);
    return (existing || []).filter((item) => !removed.has(item.analiticId));
}

export function formatClearComeToolsMessage(result: ClearComeToolsImportResult): string {
    const parts = [`Удалено карточек: ${result.deleted}`];
    if (result.blocked.length) {
        const names = result.blocked.slice(0, 12).join(', ');
        const more = result.blocked.length > 12 ? ` и ещё ${result.blocked.length - 12}` : '';
        parts.push(`Не удалены, есть проведённые документы: ${names}${more}`);
    }
    return parts.join('. ');
}

export async function clearComeToolsImport(token: string): Promise<ClearComeToolsImportResult> {
    const response = await axios.post(
        withApiDomain('/api/references/clear-come-tools-import'),
        {},
        {
            headers: {
                Authorization: `Bearer ${token}`,
                ...getNgrokBypassHeaders(),
            },
        },
    );
    const result = response.data as ClearComeToolsImportResult;
    await mutate(REFERENCE_URLS.all());
    return result;
}

export async function importComeToolsSheet(file: File, token: string): Promise<ComeToolsImportResult> {
    const rows = await parseComeToolsWorkbook(file);
    const response = await axios.post(
        withApiDomain('/api/references/import-come-tools'),
        { rows },
        {
            headers: {
                Authorization: `Bearer ${token}`,
                ...getNgrokBypassHeaders(),
            },
        },
    );
    const result = response.data as ComeToolsImportResult;
    await mutate(REFERENCE_URLS.all());
    return result;
}
