'use client'
import { t } from '@/app/i18n/t';
import { ProductionProps } from './production.props';
import styles from './production.module.css';
import { ProductionItem } from './productionItem/productionItem';
import { numberValue } from '@/app/service/common/converters';
import { useEffect, useState } from 'react';
import { totalByKey } from '../../utils/calculations';

export const Production = ({className, data, currentSection, ...props }: ProductionProps) :JSX.Element => {
    
    useEffect(()=> {
    }, [data])
    
    let datas = data ? data.filter((item: any) => item?.reportType == 'PRODUCTION')[0]?.values : []

    return (
       <>
            <div className={styles.title}>
                {t("ЦЕХЛАР")}
                
            </div>
            
            <table className={styles.table}>
                <thead>
                    <tr>
                        <td>{t("Цех")}</td>
                        <td>{t("Килинган хамир сони")}</td>
                        <td>{t("Ишлатилган загатовка")}</td>
                        <td>{t("Бир дона хамирга нис зувала")}</td>
                    </tr>
                </thead>
                
                {
                    datas && datas.length &&
                    datas
                    .map((element: any, key: number) => {
                        return <ProductionItem 
                            key={key}
                            item={element}
                        />
                    })
                }  
            
                <thead>
                    <tr>
                        <td>{t("Жами")}</td>
                        <td className={styles.totalTd}>{numberValue(totalByKey('countHamirs', datas))}</td>
                        <td className={styles.totalTd}>{numberValue(totalByKey('countZagatovka', datas))}</td>
                        <td className={styles.totalTd}>-</td>
                        
                    </tr>
                </thead>
                
            </table>
            
            
       </>
    )
} 