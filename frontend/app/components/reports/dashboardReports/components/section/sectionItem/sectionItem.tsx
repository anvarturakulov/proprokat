'use client'
import { t } from '@/app/i18n/t';
import { SectionItemProps } from './sectionItem.props';
import styles from './sectionItem.module.css';
import cn from 'classnames';
import { Htag } from '@/app/components';
import { numberValue } from '@/app/service/common/converters';

export const SectionItem = ({className, item, sectionType, ...props }: SectionItemProps) :JSX.Element => {
    const counts = (item && item.counts && item?.counts.length) ? [...item.counts] : []
    return (
       <>
          <div className={styles.item}>
            <Htag tag='h1'>{item?.section}</Htag>
            {
                ( sectionType != 'buxgalter' && sectionType != 'founder')
                && counts && counts.length &&
                counts
                .map((element: any, key: number) => {
                        return (
                            <div key = {key} className={cn(styles.box, {
                                [styles.greyRow]: (key+3) % 2 !== 0
                            })}>
                                <Htag tag='h2' className={styles.h2}>{element?.name}</Htag>
                                <div className={cn(styles.row, styles.rowCount)}>
                                    <div className={styles.title}>{t("Кун бош. колдик")}</div>
                                    <div>{numberValue(element?.startBalansCountNon)}</div>
                                </div>

                                <div className={cn(styles.row, styles.rowCount)}>
                                    <div className={styles.title}>{t("Ишл. чик. кирим")}</div>
                                    <div>{numberValue(element?.prodCountNon)}</div>
                                </div>
                                
                                <div className={cn(styles.row, styles.rowCount)}>
                                    <div className={styles.title}>{t("Ички силж. кирим")}</div>
                                    <div>{numberValue(element?.moveIncomeCountNon)}</div>
                                </div>
                                
                                <div className={cn(styles.row, styles.rowCount)}>
                                    <div className={styles.title}>{t("Сотилган нон")}</div>
                                    <div>
                                        {numberValue(element?.saleCountNon)}
                                        <span>
                                            &nbsp;({numberValue(item?.maydaSavdoCount)})
                                        </span> 
                                    </div>
                                </div>
                                <div className={cn(styles.row, styles.rowCount)}>
                                    <div className={styles.title}>{t("Заказга берилган нон")}</div>
                                    <div>
                                        {numberValue(element?.saleCountOrder)}
                                         
                                    </div>
                                </div>
                                <div className={cn(styles.row, styles.rowCount)}>
                                    <div className={styles.title}>{t("Брак(истем.) нон")}</div>
                                    <div>{numberValue(element?.brakCountNon)}</div>
                                </div>
                                <div className={cn(styles.row, styles.rowCount)}>
                                    <div className={styles.title}>{t("Ички сил. чиким")}</div>
                                    <div>{numberValue(element?.moveOutNon)}</div>
                                </div>

                                <div className={cn(styles.row, styles.rowCount)}>
                                    <div className={styles.title}>{t("Зимм. колдик нон")}</div>
                                    <div>{numberValue(element?.endBalansCountNon)}</div>
                                </div>
                            </div>
                        ) 
                            
                    })
                
            }
            <div className={styles.sumBox}>
                <Htag tag='h2' className={cn(styles.h2, styles.bottomTitle)}>{t("Пул буйича")}</Htag>
                <div className={styles.row}>
                    <div className={styles.title}>{t("Бошлангич колдик")}</div>
                    <div className={styles.value}>{numberValue(item?.startBalansSumma)}</div>
                </div>
                
                <div className={styles.row}>
                    <div className={styles.title}>{t("Пул кирим (мижозлардан)")}</div>
                    <div className={styles.value}>{numberValue(item?.incomeFromClients)}</div>
                </div>

                <div className={styles.row}>
                    <div className={styles.title}>{t("Пул кирим (ички корхоналардан)")}</div>
                    <div className={styles.value}>{numberValue(item?.incomeFromDepartments)}</div>
                </div>

                <div className={styles.row}>
                    <div className={styles.title}>{t("Пул силжишдан кирим")}</div>
                    <div className={styles.value}>{numberValue(item?.moveIncome)}</div>
                </div>

                {sectionType == 'buxgalter' && (
                    <div className={styles.row}>
                        <div className={styles.title}>{t("Бошқа кирим")}</div>
                        <div className={styles.value}>{numberValue(item?.otherIncome)}</div>
                    </div>
                )}

                <div className={styles.row}>
                    <div className={cn(styles.title, styles.totalTitle, styles.blueText)}>{t("ЖАМИ КИРИМ")}</div>
                    <div className={cn(styles.value, styles.totalValue, styles.blueText)}>{numberValue(item?.allIncome)}</div>
                </div>

                <div className={styles.row}>
                    <div className={styles.title}>{t("Харажатларга берилди")}</div>
                    <div className={styles.value}>{numberValue(item?.outForCharges)}</div>
                </div>

                <div className={styles.row}>
                    <div className={styles.title}>{t("Таъминотчиларга берилди")}</div>
                    <div className={styles.value}>{numberValue(item?.outForSuppliers)}</div>
                </div>
                
                <div className={styles.row}>
                    <div className={styles.title}>{t("Ички корхоналарга берилди")}</div>
                    <div className={styles.value}>{numberValue(item?.outForDepartments)}</div>
                </div>
                
                <div className={styles.row}>
                    <div className={styles.title}>{t("Пул силжиш чиким")}</div>
                    <div className={styles.value}>{numberValue(item?.moveOut)}</div>
                </div>

                <div className={styles.row}>
                    <div className={styles.title}>{t("Таъсисчига берилди")}</div>
                    <div className={styles.value}>{numberValue(item?.outForFounder)}</div>
                </div>

                {sectionType == 'buxgalter' && (
                    <div className={styles.row}>
                        <div className={styles.title}>{t("Бошқа чиким")}</div>
                        <div className={styles.value}>{numberValue(item?.otherOut)}</div>
                    </div>
                )}

                <div className={styles.row}>
                    <div className={cn(styles.title, styles.totalTitle, styles.redText)}>{t("ЖАМИ ЧИКИМ")}</div>
                    <div className={cn(styles.value, styles.totalValue, styles.redText)}>{numberValue(item?.allOut)}</div>
                </div>

                <div className={styles.row}>
                    <div className={styles.title}>{t("Охирги колдик")}</div> 
                    <div className={styles.value}>{numberValue(item?.endBalansSumma)}</div>
                </div>
            </div>
            
          </div>
      </>
    )
} 