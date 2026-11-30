import { t } from '@/app/i18n/t';
import { JournalMeta } from '@/app/service/documents/getJournalMeta';
import { formatDisplayDate, formatDisplayDateTime } from '@/app/utils/formatDisplayDate';

export const getTitleText = (contentType: string | undefined): string => {
    switch(contentType) {
        case 'document': return t('Хужжатлар')
        case 'reference': return t('Номлар')
        case 'servis': return t('Дастур')
        default: return t('Хисоботлар')
    }
}

export const getButtonText = (contentType: string | undefined): string => {
    switch(contentType) {
        case 'document': return t('Янги хужжат')
        case 'reference': return t('Янги ном')
        case 'servis': return t('Янги хусусият')
        default: return t('Янги элемент')
    }
}

export const getFirstText = (contentType: string | undefined, isNewDocument: boolean, isNewReference: boolean, isNewSetting?: boolean): string => {
    if (contentType === 'document') {
        return isNewDocument ? t('буйича янги хужжат тузиш') : t('буйича хужжатни куриш')
    } else if (contentType === 'servis') {
        return isNewSetting ? t('буйича янги хусусият тузиш') : t('буйича хусусиятни куриш')
    } else {
        return isNewReference ? t('буйича янги ном очиш') : t('буйича номни куриш')
    }
}

export const getSecondText = (contentType: string | undefined): string => {
    switch(contentType) {
        case 'document': return t('буйича хужжатлар руйхати')
        case 'reference': return t('буйича номлар руйхати')
        case 'servis': return t('буйича хусусиятлар руйхати')
        default: return t('буйича хисобот')
    }
}

const formatJournalDate = (value: number | string | null | undefined): string => {
    if (value == null) return '—';
    const num = typeof value === 'number' ? value : Number(new Date(value).getTime());
    return formatDisplayDate(num) || '—';
};

const formatJournalDateTime = (value: number | string | null | undefined): string => {
    if (value == null) return '—';
    const num = typeof value === 'number' ? value : Number(new Date(value).getTime());
    return formatDisplayDateTime(num) || '—';
};

export const JOURNAL_META_PLACEHOLDER = 'Охирги хужжат санаси';

export const getJournalMetaText = (journalMeta?: JournalMeta | null): string => {
    if (!journalMeta) return '';
    if (journalMeta.lastDocumentDate == null && journalMeta.lastModifiedAt == null) {
        return t('Хужжатлар йўқ');
    }
    return [
        t('Охирги хужжат санаси: {{date}}', { date: formatJournalDate(journalMeta.lastDocumentDate) }),
        t('Охирги ўзгариш: {{date}}', { date: formatJournalDateTime(journalMeta.lastModifiedAt) }),
    ].join(' · ');
};

export const getDateRangeText = (dateStart: number | undefined, dateEnd: number | undefined): string => {
    if (!dateStart || !dateEnd) return ''
    
    const formatDate = (date: number) => formatDisplayDate(date)
    
    const dateStartInStr = formatDate(dateStart)
    const dateEndInStr = formatDate(dateEnd)
    return t('оралик сана: {{start}} дан {{end}} гача', { start: dateStartInStr, end: dateEndInStr })
} 