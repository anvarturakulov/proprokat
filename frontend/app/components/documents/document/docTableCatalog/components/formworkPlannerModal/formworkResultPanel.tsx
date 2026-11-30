'use client';
import { t } from '@/app/i18n/t';

import React from 'react';
import cn from 'classnames';
import { FormworkKind, FORMWORK_KIND_LABELS } from '@/app/interfaces/reference.interface';
import { FormworkSolveResult, FwSpecRow } from '@/app/service/formwork/formwork.types';
import styles from './formworkPlannerModal.module.css';

interface FormworkResultPanelProps {
  result: FormworkSolveResult;
  compact?: boolean;
}

const GROUPS: { kinds: FormworkKind[]; title: string }[] = [
  { kinds: [FormworkKind.PANEL], title: FORMWORK_KIND_LABELS[FormworkKind.PANEL] },
  {
    kinds: [FormworkKind.CORNER_OUTER, FormworkKind.CORNER_INNER],
    title: 'Бурчак элементлари',
  },
  {
    kinds: [FormworkKind.LOCK, FormworkKind.BRACE, FormworkKind.TIE],
    title: 'Бутловчилар',
  },
];

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

export const SpecTable = ({ spec, stockKnown }: { spec: FwSpecRow[]; stockKnown: boolean }) => (
  <table className={styles.table}>
    <thead>
      <tr>
        <th>{t("Номи")}</th>
        <th className={styles.num}>{t("Керак")}</th>
        {stockKnown && <th className={styles.num}>{t("Складда")}</th>}
        {stockKnown && <th className={styles.num}>{t("Берилади")}</th>}
        {stockKnown && <th className={styles.num}>{t("Етишмайди")}</th>}
      </tr>
    </thead>
    <tbody>
      {GROUPS.map((group) => {
        const rows = spec.filter((r) => group.kinds.includes(r.kind));
        if (!rows.length) return null;
        return (
          <React.Fragment key={group.title}>
            <tr className={styles.groupRow}>
              <td colSpan={stockKnown ? 5 : 2}>{group.title}</td>
            </tr>
            {rows.map((r) => (
              <tr key={r.analiticId}>
                <td>
                  {r.name}
                  {r.size ? <span style={{ color: '#64748b' }}> · {r.size}</span> : null}
                  {r.idealNeed !== r.need && (
                    <span style={{ color: '#64748b' }} title={t("Оптимал вариантда")}>
                      {' '}
                      {t("(опт.")} {fmt(r.idealNeed)})
                    </span>
                  )}
                </td>
                <td className={styles.num}>{fmt(r.need)}</td>
                {stockKnown && <td className={styles.num}>{fmt(r.stock)}</td>}
                {stockKnown && (
                  <td className={cn(styles.num, { [styles.okCell]: r.issue > 0 })}>{fmt(r.issue)}</td>
                )}
                {stockKnown && (
                  <td className={cn(styles.num, { [styles.shortCell]: r.shortage > 0 })}>
                    {r.shortage > 0 ? fmt(r.shortage) : '—'}
                  </td>
                )}
              </tr>
            ))}
          </React.Fragment>
        );
      })}
    </tbody>
  </table>
);

export default function FormworkResultPanel({ result, compact }: FormworkResultPanelProps) {
  const fw = result.totals;
  const shortageRows = result.spec.filter((r) => r.shortage > 0);

  return (
    <>
      <div className={styles.card}>
        <h4 className={styles.cardTitle}>
          {t("Натижа")}
          <span className={cn(styles.stockBadge, { [styles.stockBadgeUnknown]: !result.stockKnown })}>
            {result.stockKnown ? t("Склад қолдиғи ҳисобга олинган") : t("Склад қолдиғи номаълум")}
          </span>
        </h4>
        <div className={styles.totals}>
          <div>
            {t("Яруслар:")} <b>{result.tiers.map((h) => `${h}`).join(' + ')} {t("мм")}</b>
          </div>
          <div>
            {t("Щитлар:")} <b>{fw.panels}</b>
          </div>
          <div>
            {t("Ташқи контур:")} <b>{(fw.outerLength / 1000).toFixed(2)} {t("м")}</b>
          </div>
          <div>
            {t("Ички контур:")} <b>{(fw.holeLength / 1000).toFixed(2)} {t("м")}</b>
          </div>
          <div>
            {t("Бурчаклар:")} <b>{fw.cornersOuter}</b> {t("ташқи,")} <b>{fw.cornersInner}</b> {t("ички")}
          </div>
          <div>
            {t("Стыклар:")} <b>{fw.joints}</b>
          </div>
        </div>
      </div>

      {result.warnings.length > 0 && (
        <div>
          {result.warnings.map((w, i) => (
            <div key={i} className={styles.warning}>
              {w}
            </div>
          ))}
        </div>
      )}

      {!compact && shortageRows.length > 0 && (
        <div className={styles.card} style={{ borderColor: '#fecaca', background: '#fff5f5' }}>
          <h4 className={styles.cardTitle} style={{ color: '#b91c1c' }}>
            {t("Складда етишмайди")}
          </h4>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12 }}>
            {shortageRows.map((r) => (
              <li key={r.analiticId}>
                {r.name}
                {r.size ? ` (${r.size})` : ''}: <b>{fmt(r.shortage)}</b> {t("дона")}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={styles.card}>
        <h4 className={styles.cardTitle}>{t("Спецификация")}</h4>
        {result.spec.length ? (
          <SpecTable spec={result.spec} stockKnown={result.stockKnown} />
        ) : (
          <div className={styles.empty}>{t("Ҳисоблаш учун элементлар йўқ")}</div>
        )}
      </div>
    </>
  );
}
