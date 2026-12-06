'use client'
import { t } from '@/app/i18n/t';
import { CashOperationsProps } from './cashOperations.props';
import styles from './cashOperations.module.css';
import { CashOperationsItem } from './cashOperationsItem/cashOperationsItem';
import { useMemo, useState } from 'react';
import { getDataForSwr } from '@/app/service/common/getDataForSwr';
import useSWR from 'swr';
import { useAppContext } from '@/app/context/app.context';
import { useEnterpriseName } from '../../hooks/useEnterpriseName';
import { UserRoles } from '@/app/interfaces/user.interface';

const ALL_CASHES = 'all';

export const CashOperations = ({className, data, currentSection, ...props }: CashOperationsProps) :JSX.Element => {
    const enterpriseName = useEnterpriseName();
    let title = 'КАССА ОПЕРАЦИЯЛАР'

    const {mainData} = useAppContext();
    const { user } = mainData.users;
    const token = user?.token;
    const urlReferences = process.env.NEXT_PUBLIC_DOMAIN+'/api/references/all/';

    const { data : references } = useSWR(urlReferences, (urlReferences) => getDataForSwr(urlReferences, token));

    const allSections = useMemo(() => {
        const values = data ? data.filter((item: any) => item?.reportType == `CASHOPERATIONS`)[0]?.values : [];
        return Array.isArray(values) ? values : [];
    }, [data]);

    const visibleSections = useMemo(() => {
        if (user?.role !== UserRoles.GLAVBUX) return allSections;
        const allowed = new Set(
            (Array.isArray(user.allowedStorageIds) ? user.allowedStorageIds : [])
                .map((id) => Number(id))
                .filter((id) => Number.isFinite(id) && id > 0),
        );
        return allSections.filter((item: any) => allowed.has(Number(item?.sectionId)));
    }, [allSections, user?.role, user?.allowedStorageIds]);

    const [selectedCashId, setSelectedCashId] = useState<number | typeof ALL_CASHES | null>(null);

    const effectiveCashId = useMemo(() => {
        if (!visibleSections.length) return null;
        if (selectedCashId === ALL_CASHES) return ALL_CASHES;
        if (visibleSections.some((item: any) => Number(item.sectionId) === Number(selectedCashId))) {
            return selectedCashId;
        }
        return Number(visibleSections[0].sectionId);
    }, [visibleSections, selectedCashId]);

    const shown = visibleSections.filter((item: any) => {
        if (currentSection && currentSection != item.section) return false;
        if (effectiveCashId === ALL_CASHES) return true;
        return Number(item.sectionId) === Number(effectiveCashId);
    });

    return (
       <>
            <div className={styles.title}>
                {title}
                {enterpriseName && <span> - {enterpriseName}</span>}
            </div>
            {visibleSections.length > 0 && (
                <div className={styles.filters}>
                    <label className={styles.filterItem}>
                        <span>{t("Касса")}</span>
                        <select
                            className={styles.select}
                            value={effectiveCashId ?? ''}
                            onChange={(e) => {
                                const value = e.target.value;
                                setSelectedCashId(value === ALL_CASHES ? ALL_CASHES : Number(value));
                            }}
                        >
                            <option value={ALL_CASHES}>{t("Барчаси")}</option>
                            {visibleSections.map((item: any) => (
                                <option key={item.sectionId} value={item.sectionId}>
                                    {item.section}
                                </option>
                            ))}
                        </select>
                    </label>
                </div>
            )}
            {user?.role === UserRoles.GLAVBUX && visibleSections.length === 0 && (
                <div className={styles.empty}>{t("Кассалар белгиланмаган")}</div>
            )}
            <div className={styles.itemsBox}>
                {
                    shown.map((element: any, key: number) => {
                        return <CashOperationsItem 
                            key={element.sectionId ?? key}
                            item={element}
                            references={references}
                        />
                    })
                }  
            </div>
       </>
    )
} 
