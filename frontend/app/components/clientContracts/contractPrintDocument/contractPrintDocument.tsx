'use client';
import { t } from '@/app/i18n/t';

import { forwardRef } from 'react';
import styles from './contractPrintDocument.module.css';

export type ContractPrintOrderLine = {
    index: number;
    orderLabel: string;
    count: number;
    orderPrice: number;
    additionalExpenses: number;
    lineTotal: number;
};

export type ContractPrintItemLine = {
    index: number;
    kind: string;
    name: string;
    count: number;
    price: number;
    amount: number;
};

export type ContractPrintDocumentProps = {
    contractNumber: string;
    contractDateMs: number;
    clientName: string;
    orders: ContractPrintOrderLine[];
    items?: ContractPrintItemLine[];
    expenseTotal: number;
    sumOrderPrices: number;
    grandTotal: number;
};

function formatDate(ms: number): string {
    return new Date(ms).toLocaleDateString('ru-RU');
}

function formatSum(n: number): string {
    return n.toLocaleString('ru-RU');
}

const ContractPrintDocument = forwardRef<HTMLDivElement, ContractPrintDocumentProps>(
    (
        {
            contractNumber,
            contractDateMs,
            clientName,
            orders,
            items = [],
            expenseTotal,
            sumOrderPrices,
            grandTotal,
        },
        ref,
    ) => {
        const numLabel = contractNumber.trim() || '___________';
        return (
            <div ref={ref} className={styles.root}>
                <h1 className={styles.title}>{t("Мижоз билан шартнома")}</h1>
                <p className={styles.sub}>
                    <strong>{t("Шартнома №")}</strong> {numLabel} &nbsp;&nbsp; <strong>{t("сана:")}</strong>{' '}
                    {formatDate(contractDateMs)}
                </p>

                <div className={styles.block}>
                    <p className={styles.blockTitle}>{t("1. Томонлар")}</p>
                    <p className={styles.p}>
                        <strong>{t("Бажарувчи:")}</strong> _________________________________
                    </p>
                    <p className={styles.p}>
                        <strong>{t("Буюртмачи (мижоз):")}</strong> {clientName || '—'}
                    </p>
                </div>

                <div className={styles.block}>
                    <p className={styles.blockTitle}>{t("2. Буюртмалар")}</p>
                    <table className={styles.table}>
                        <thead>
                            <tr>
                                <th style={{ width: '8%' }}>№</th>
                                <th>{t("Буюртма (ариза)")}</th>
                                <th style={{ width: '12%' }}>{t("Сони")}</th>
                                <th style={{ width: '16%' }}>{t("Нарх")}</th>
                                <th style={{ width: '16%' }}>{t("Жами")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {orders.length === 0 ? (
                                <tr>
                                    <td colSpan={5} style={{ textAlign: 'center' }}>
                                        —
                                    </td>
                                </tr>
                            ) : (
                                orders.map((r) => (
                                    <tr key={r.index}>
                                        <td style={{ textAlign: 'center' }}>{r.index}</td>
                                        <td>{r.orderLabel || '—'}</td>
                                        <td style={{ textAlign: 'right' }}>{formatSum(r.count)}</td>
                                        <td style={{ textAlign: 'right' }}>{formatSum(r.orderPrice)}</td>
                                        <td style={{ textAlign: 'right' }}>{formatSum(r.lineTotal)}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                <div className={styles.block}>
                    <p className={styles.blockTitle}>{t("3. ТМЦ ва хизматлар")}</p>
                    <table className={styles.table}>
                        <thead>
                            <tr>
                                <th style={{ width: '8%' }}>№</th>
                                <th style={{ width: '16%' }}>{t("Тури")}</th>
                                <th>{t("Номи")}</th>
                                <th style={{ width: '12%' }}>{t("Сони")}</th>
                                <th style={{ width: '16%' }}>{t("Нарх")}</th>
                                <th style={{ width: '16%' }}>{t("Жами")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.length === 0 ? (
                                <tr>
                                    <td colSpan={6} style={{ textAlign: 'center' }}>
                                        —
                                    </td>
                                </tr>
                            ) : (
                                items.map((e) => (
                                    <tr key={e.index}>
                                        <td style={{ textAlign: 'center' }}>{e.index}</td>
                                        <td>{e.kind}</td>
                                        <td>{e.name}</td>
                                        <td style={{ textAlign: 'right' }}>{formatSum(e.count)}</td>
                                        <td style={{ textAlign: 'right' }}>{formatSum(e.price)}</td>
                                        <td style={{ textAlign: 'right' }}>{formatSum(e.amount)}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                    <p className={styles.p}>
                        <strong>{t("Буюртмалар жами:")}</strong> {formatSum(sumOrderPrices)} {t("сўм")}
                    </p>
                    <p className={styles.p}>
                        <strong>{t("ТМЦ / хизматлар жами:")}</strong> {formatSum(expenseTotal)} {t("сўм")}
                    </p>
                    <p className={styles.p}>
                        <strong>{t("Умумий тўлов суммаси:")}</strong> {formatSum(grandTotal)} {t("сўм")}
                    </p>
                </div>

                <div className={styles.signRow}>
                    <div className={styles.signCol}>{t("Бажарувчи / имзо")}</div>
                    <div className={styles.signCol}>{t("Буюртмачи / имзо")}</div>
                </div>
            </div>
        );
    },
);

ContractPrintDocument.displayName = 'ContractPrintDocument';

export default ContractPrintDocument;
