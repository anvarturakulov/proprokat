'use client'
import { t } from '@/app/i18n/t';

import styles from '../personal/personal.module.css';
import { useAppContext } from '@/app/context/app.context';
import { PersonalItem } from '../personal/personalItem/personalItem';
import { numberValue } from '@/app/service/common/converters';

export const DelivererPersonal = (): JSX.Element => {
    const { mainData } = useAppContext()
    const { delivererPersonal } = mainData.report

    let TOTALPOSUM = 0, TOTALTDSUM = 0, TOTALTKSUM = 0, TOTALKOSUM = 0
    const datas = delivererPersonal ? delivererPersonal?.values : []
    if (datas.length > 0) {
        TOTALPOSUM = datas.reduce((summa: number, item:any) => summa + (item.POSUM ? -item.POSUM : 0), 0);
        TOTALTDSUM = datas.reduce((summa: number, item:any) => summa + (item.TDSUM || 0), 0);
        TOTALTKSUM = datas.reduce((summa: number, item:any) => summa + (item.TKSUM || 0), 0);
        TOTALKOSUM = TOTALPOSUM + TOTALTKSUM-TOTALTDSUM;
    }

    return (
       <div className={styles.sectionContainer}>
            <div className={styles.tableWrap}>
            <table className={styles.table}>
                <thead>
                    <tr>
                        <td>№</td>
                        <td className={styles.titleName}>{t("Доставщик")}</td>
                        <td className={styles.titleValue}>{t("сана")}</td>
                        <td className={styles.titleValue}>{t("цех")}</td>
                        <td className={styles.titleValue}>{t("изox")}</td>
                        <td className={styles.titleValue}>{t("Колдик сумма")}</td>
                        <td className={styles.titleValue}>{t("Хисобланди")}</td>
                        <td className={styles.titleValue}>{t("Туланди")}</td>
                        <td className={styles.titleValue}>{t("Колдик сумма")}</td>
                    </tr>
                </thead>
                {
                    datas && datas.length &&
                    datas
                    .sort((a:any, b:any) => a.name.localeCompare(b.name))
                    .map((element: any, key: number) => (
                        <PersonalItem key={key} item={element} />
                    ))
                }
                <thead>
                    <tr>
                        <td></td>
                        <td className={styles.titleName}>{t("Жами")}</td>
                        <td className={styles.titleValue}></td>
                        <td className={styles.titleValue}></td>
                        <td className={styles.titleValue}></td>
                        <td className={styles.titleValue}>{numberValue(TOTALPOSUM)}</td>
                        <td className={styles.titleValue}>{numberValue(TOTALTKSUM)}</td>
                        <td className={styles.titleValue}>{numberValue(TOTALTDSUM)}</td>
                        <td className={styles.titleValue}>{numberValue(TOTALKOSUM)}</td>
                    </tr>
                </thead>
            </table>
            </div>
       </div>
    )
}
