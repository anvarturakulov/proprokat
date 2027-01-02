export const MAX_XLSX_BYTES = 10 * 1024 * 1024;

export function assertXlsxFileSize(file: File): void {
    if (file.size > MAX_XLSX_BYTES) {
        throw new Error('Файл слишком большой (макс. 10 МБ)');
    }
}
