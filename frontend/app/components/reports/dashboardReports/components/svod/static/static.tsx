'use client'
import { t } from '@/app/i18n/t';
import { StaticProps } from './static.props';
import styles from './static.module.css';
import { useEffect } from 'react';
import { numberValue } from '@/app/service/common/converters';

export const Static = ({className, data, ...props }: StaticProps) :JSX.Element => {
    
    useEffect(()=> {

    }, [data])
    
    const values = data?.values ?? [];

    return (
       <div>
            <div className={styles.title}>{t("Пул харакати буйича маълумотлар")}</div>
            <table className={styles.table}>
                <thead className={styles.thead}>
                    <tr>
                        <td>№</td>
                        <td>{t("Курсаткич номи")}</td>
                        <td>...</td>
                        <td>{t("Сумма")}</td>
                    </tr>
                </thead>
                <tbody>
                    
                    <tr>
                        <td className={styles.value}>1</td>
                        <td className={styles.caption}>{t("Мижозлардан кирим")}</td>
                        <td className={styles.value}></td>
                        <td className={styles.value}>{numberValue(values?.incomeFromClients)}</td>
                    </tr>
                    <tr>
                        <td className={styles.value}>2</td>
                        <td className={styles.caption}>{t("Ички корхоналардан кирим")}</td>
                        <td className={styles.value}></td>
                        <td className={styles.value}>{numberValue(values?.incomeFromDepartments)}</td>
                    </tr>
                    <tr>
                        <td className={styles.value}>3</td>
                        <td className={styles.caption}>{t("Таъминотчилардан кайтган кирим")}</td>
                        <td className={styles.value}></td>
                        <td className={styles.value}>{numberValue(values?.incomeFromSuppliers)}</td>
                    </tr>
                    <tr>
                        <td className={styles.valueBold}>4</td>
                        <td className={styles.captionBold}>{t("Жами кирим")}</td>
                        <td className={styles.valueBold}></td>
                        <td className={styles.valueBold}>{numberValue(values?.totalIncome)}</td>
                    </tr>
                    <tr>
                        <td className={styles.value}>5</td>
                        <td className={styles.caption}>{t("Харажатга берилган")}</td>
                        <td className={styles.value}></td>
                        <td className={styles.value}>{numberValue(values?.leaveCashForCharges)}</td>
                    </tr>
                    <tr>
                        <td className={styles.value}>6</td>
                        <td className={styles.caption}>{t("Иш хакига берилган")}</td>
                        <td className={styles.value}></td>
                        <td className={styles.value}>{numberValue(values?.leaveCashForZp)}</td>
                    </tr>
                    <tr>
                        <td className={styles.value}>7</td>
                        <td className={styles.caption}>{t("Мижозларга кайтарилган")}</td>
                        <td className={styles.value}></td>
                        <td className={styles.value}>{numberValue(values?.leaveCashForClients)}</td>
                    </tr>
                    <tr>
                        <td className={styles.value}>8</td>
                        <td className={styles.caption}>{t("Ички корхоналарга берилган")}</td>
                        <td className={styles.value}></td>
                        <td className={styles.value}>{numberValue(values?.leaveCashForDepartments)}</td>
                    </tr>
                    <tr>
                        <td className={styles.value}>9</td>
                        <td className={styles.caption}>{t("Таъминотчиларга берилган")}</td>
                        <td className={styles.value}></td>
                        <td className={styles.value}>{numberValue(values?.leaveCashForSuppliers)}</td>
                    </tr>

                    <tr>
                        <td className={styles.value}>10</td>
                        <td className={styles.caption}>{t("Таъсисчиларга берилган")}</td>
                        <td className={styles.value}></td>
                        <td className={styles.value}>{numberValue(values?.leaveCashForFounder)}</td>
                    </tr>
                    <tr>
                        <td className={styles.valueBold}>11</td>
                        <td className={styles.captionBold}>{t("Жами харажат")}</td>
                        <td className={styles.valueBold}></td>
                        <td className={styles.valueBold}>{numberValue(values?.totalLeaveCash)}</td>
                    </tr>
                    
                </tbody>
            </table>
       </div>
    )
} 

