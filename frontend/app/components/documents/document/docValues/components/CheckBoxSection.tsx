import { useLang } from '@/app/i18n/LanguageProvider';
import React, { memo } from 'react';
import cn from 'classnames';
import { DocumentType } from '@/app/interfaces/document.interface';
import { CheckBoxInForm } from '../../inputs/checkBoxInForm/checkBoxInForm';
import { DOC_VALUES_LABELS } from '../constants/docValues.constants';
import styles from '../docValues.module.css';

interface CheckBoxSectionProps {
  contentName: string;
  checkboxStates: {
    hasWorkers: boolean;
    hasMediators: boolean;
    hasDeliverers: boolean;
    hasPartners: boolean;
    hasClients: boolean;
    hasFounders: boolean;
    hasDepartments: boolean;
    hasPayroll: boolean;
  };
}

const CheckBoxSection = memo<CheckBoxSectionProps>(({ checkboxStates, contentName }) => { useLang();
  const isLeaveCash = contentName === DocumentType.LeaveCash;

  return (
    <div className={cn(styles.checkBoxs, isLeaveCash && styles.checkBoxsLeaveCash)}>
      {checkboxStates.hasWorkers && (
        <CheckBoxInForm label={DOC_VALUES_LABELS.WORKER} id={'worker'} compact={isLeaveCash} />
      )}

      {checkboxStates.hasMediators && (
        <CheckBoxInForm label={DOC_VALUES_LABELS.MEDIATOR} id={'mediator'} compact={isLeaveCash} />
      )}

      {checkboxStates.hasDeliverers && (
        <CheckBoxInForm label={DOC_VALUES_LABELS.DELIVERER} id={'deliverer'} compact={isLeaveCash} />
      )}

      {checkboxStates.hasPartners && (
        <CheckBoxInForm label={DOC_VALUES_LABELS.PARTNER} id={'partner'} compact={isLeaveCash} />
      )}

      {checkboxStates.hasClients && (
        <CheckBoxInForm label={DOC_VALUES_LABELS.CLIENT} id={'client'} compact={isLeaveCash} />
      )}

      {checkboxStates.hasFounders && (
        <CheckBoxInForm label={DOC_VALUES_LABELS.FOUNDER} id={'founder'} compact={isLeaveCash} />
      )}

      {checkboxStates.hasPayroll && (
        <CheckBoxInForm label={DOC_VALUES_LABELS.PAYROLL} id={'payroll'} compact={isLeaveCash} />
      )}

      {checkboxStates.hasDepartments && (
        <CheckBoxInForm label={DOC_VALUES_LABELS.DEPARTMENT} id={'department'} compact={isLeaveCash} />
      )}
    </div>
  );
});

CheckBoxSection.displayName = 'CheckBoxSection';

export default CheckBoxSection;
