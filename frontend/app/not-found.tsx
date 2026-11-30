import { t } from '@/app/i18n/t';
export default function NotFound() {
  return (
    <div style={{ 
      display: 'flex', 
      justifyContent: 'center', 
      alignItems: 'center', 
      height: '100vh',
      flexDirection: 'column',
      fontFamily: 'Arial, sans-serif'
    }}>
      <h1 style={{ fontSize: '72px', margin: '0', color: 'var(--text)' }}>404</h1>
      <p style={{ fontSize: '18px', color: 'var(--text-muted)', marginTop: '10px' }}>{t("Страница не найдена")}</p>
    </div>
  );
}











