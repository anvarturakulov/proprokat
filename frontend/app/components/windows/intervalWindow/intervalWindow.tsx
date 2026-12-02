import { t } from '@/app/i18n/t';
import { IntervalProps } from "./intervalWindow.props";
import styles from './intervalWindow.module.css';
import { Button } from '../../common/button/Button';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Interval } from '@/app/interfaces/document.interface';
import { useAppContext } from '@/app/context/app.context';
import { useControlledDateInput } from '@/app/hooks/useControlledDateInput';
import { endOfZonedDay } from '@/app/utils/appTime';
import { parseDateInputValue } from '@/app/utils/dateInput';

export const IntervalWindow = ({className, ...props}: IntervalProps): JSX.Element => {
  
  const {mainData, setMainData} = useAppContext();
  const [interval, setInterval] = useState<Interval>({...mainData.journal.interval})
  const wasOpenRef = useRef(false);
  const savedIntervalRef = useRef(mainData.journal.interval);
  savedIntervalRef.current = mainData.journal.interval;

  useEffect(() => {
    const open = mainData.journal.showIntervalWindow;
    if (open && !wasOpenRef.current) {
      setInterval({ ...savedIntervalRef.current });
    }
    wasOpenRef.current = open;
  }, [mainData.journal.showIntervalWindow]);

  const onCommitDateStart = useCallback(
    (parsed: number) => {
      setInterval((prev) => ({
        ...prev,
        dateStart: parsed,
      }));
    },
    [],
  );

  const onCommitDateEnd = useCallback(
    (parsed: number) => {
      setInterval((prev) => ({
        ...prev,
        dateEnd: endOfZonedDay(parsed) ?? parsed,
      }));
    },
    [],
  );

  const dateStartInput = useControlledDateInput(interval.dateStart, onCommitDateStart);
  const dateEndInput = useControlledDateInput(interval.dateEnd, onCommitDateEnd);

  const saveData = (next: Interval) => {
    const {dateStart, dateEnd} = next;

    if (!(dateStart <= dateEnd)) {
      alert(t("Сана киритишда хатолик"))
      return;
    }
    if (!setMainData) return;

    setMainData('interval', { dateStart, dateEnd })
    setMainData('showIntervalWindow', false);
    setMainData('updateDataForDocumentJournal', false);
    if (mainData.journal.applyIntervalOnSave) {
      setMainData('showAllDocuments', false);
    }
    setMainData('applyIntervalOnSave', false);
  }

  const saveFromInputs = () => {
    const startRaw = dateStartInput.inputRef.current?.value ?? '';
    const endRaw = dateEndInput.inputRef.current?.value ?? '';
    const dateStart = parseDateInputValue(startRaw);
    const endParsed = parseDateInputValue(endRaw);
    if (dateStart == null || endParsed == null) {
      alert(t("Сана киритишда хатолик"))
      return;
    }
    saveData({
      dateStart,
      dateEnd: endOfZonedDay(endParsed) ?? endParsed,
    });
  }

  const handleDateKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
  }

  const handleDateKeyUp = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    saveFromInputs();
  }

  const closeWindow = () => {
    if (!setMainData) return;
    setMainData('showIntervalWindow', false);
    setMainData('applyIntervalOnSave', false);
  }

  return (
      <>
          { mainData.journal.showIntervalWindow && 
            <div
              className={styles.backdrop}
              role="presentation"
              onClick={closeWindow}
            >
              <div
                className={styles.box}
                role="dialog"
                aria-modal="true"
                onClick={(e) => e.stopPropagation()}
              >
                <div>{t("Интервал саналарини киритинг")}</div>
                <input 
                  type='date' 
                  className={styles.input} 
                  id='dateStart' 
                  ref={dateStartInput.inputRef}
                  defaultValue={dateStartInput.defaultValue}
                  onChange={dateStartInput.handleChange}
                  onBlur={dateStartInput.handleBlur}
                  onKeyDown={handleDateKeyDown}
                  onKeyUp={handleDateKeyUp}
                  min={dateStartInput.min}
                  max={dateStartInput.max}
                />
                <input 
                  type='date' 
                  className={styles.input} 
                  id='dateEnd' 
                  ref={dateEndInput.inputRef}
                  defaultValue={dateEndInput.defaultValue}
                  onChange={dateEndInput.handleChange}
                  onBlur={dateEndInput.handleBlur}
                  onKeyDown={handleDateKeyDown}
                  onKeyUp={handleDateKeyUp}
                  min={dateEndInput.min}
                  max={dateEndInput.max}
                />
                <div className={styles.btnBox}>
                  <Button type="button" appearance='primary' onClick={saveFromInputs}> {t("Саклаш")} </Button>
                  <Button type="button" appearance='ghost' onClick={closeWindow}> {t("Чикиш")} </Button>
                </div>
              </div>
            </div>
          }
      </>
  )
}
