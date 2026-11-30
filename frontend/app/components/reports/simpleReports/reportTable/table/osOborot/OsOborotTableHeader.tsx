import { t } from '@/app/i18n/t';
import styles from './osOborot.module.css';

export const OsOborotTableHeader = (): JSX.Element => (
  <thead>
    <tr>
      <td className={styles.stickyCol} rowSpan={2}>
        №
      </td>
      <td className={styles.stickyCol} rowSpan={2}>
        {t("Наименование")}
      </td>
      <td className={styles.stickyCol} rowSpan={2}>
        {t("Артикул")}
      </td>
      <td className={styles.groupHead} colSpan={3}>
        {t("Бошлангич колдик")}
      </td>
      <td className={styles.groupHead} colSpan={2}>
        {t("Кирим")}
      </td>
      <td className={styles.groupHead} colSpan={2}>
        {t("Чиким")}
      </td>
      <td className={styles.groupHead} colSpan={3}>
        {t("Охирги колдик")}
      </td>
    </tr>
    <tr>
      <td className={styles.subHead}>{t("Баланс киймат")}</td>
      <td className={styles.subHead}>{t("Амортизация")}</td>
      <td className={styles.subHead}>{t("Колдик киймат")}</td>
      <td className={styles.subHead}>{t("Асосий восита")}</td>
      <td className={styles.subHead}>{t("Амортизация")}</td>
      <td className={styles.subHead}>{t("Асосий восита")}</td>
      <td className={styles.subHead}>{t("Амортизация")}</td>
      <td className={styles.subHead}>{t("Баланс киймат")}</td>
      <td className={styles.subHead}>{t("Амортизация")}</td>
      <td className={styles.subHead}>{t("Колдик киймат")}</td>
    </tr>
  </thead>
);
