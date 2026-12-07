'use client'
import { t } from '@/app/i18n/t';
import { useAppContext } from '@/app/context/app.context';
import { useGlobalReservationCleanup } from '@/app/context/websocket.context';
import { DocumentType } from '@/app/interfaces/document.interface';
import { getKeyEnum } from '@/app/service/common/getKeyEnum';
import { autoMinimizeOpenEditors } from '@/app/service/common/minimizeWindow';
import { setNewDocumentParams } from '@/app/service/documents/setNewDocumentParams';
import { journalShowsAllDocumentsByDefault } from '@/app/components/journals/journal/helpers/journal.utils';
import styles from './quickActions.module.css';

type QuickAction = {
  documentType: DocumentType;
  contentTitle: string;
  label: string;
  tone: 'transfer' | 'receive';
};

const actions: QuickAction[] = [
  {
    documentType: DocumentType.TransferToolsToClient,
    contentTitle: 'Узатиш',
    label: 'Ускуна узатиш',
    tone: 'transfer',
  },
  {
    documentType: DocumentType.ReceiveToolsFromClient,
    contentTitle: 'Олиш',
    label: 'Ускуна қайтариш',
    tone: 'receive',
  },
];

function TransferIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={styles.icon}>
      <rect x="4" y="16" width="22" height="18" rx="3" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path d="M8 16v-3a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path d="M28 25h14M36 19l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ReturnIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={styles.icon}>
      <path d="M20 12H12a6 6 0 0 0-6 6v4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M12 8l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="18" y="18" width="24" height="18" rx="3" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path d="M22 18v-2a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v2" fill="none" stroke="currentColor" strokeWidth="2.5" />
    </svg>
  );
}

export const QuickActions = (): JSX.Element => {
  const { mainData, setMainData } = useAppContext();
  const { clearAllGlobalReservations } = useGlobalReservationCleanup();

  const openJournal = (action: QuickAction) => {
    if (!setMainData) return;

    const contentName = action.documentType;
    clearAllGlobalReservations();
    autoMinimizeOpenEditors(mainData, setMainData);

    const nextMainData = {
      ...mainData,
      document: {
        ...mainData.document,
        contentName,
        contentTitle: action.contentTitle,
        contentType: 'document' as const,
      },
    };

    setMainData('activeMenuKey', getKeyEnum(contentName, 'document'));
    setMainData('contentType', 'document');
    setMainData('contentTitle', action.contentTitle);
    setMainData('contentName', contentName);
    setMainData('mainPage', false);
    setMainData('clearControlElements', true);
    setMainData('showAllDocuments', journalShowsAllDocumentsByDefault(contentName));
    setNewDocumentParams(setMainData, nextMainData);
  };

  return (
    <div className={styles.row}>
      {actions.map((action) => (
        <button
          key={action.documentType}
          type="button"
          className={`${styles.button} ${styles[action.tone]}`}
          onClick={() => openJournal(action)}
        >
          {action.tone === 'transfer' ? <TransferIcon /> : <ReturnIcon />}
          <span className={styles.label}>{t(action.label)}</span>
        </button>
      ))}
    </div>
  );
};
