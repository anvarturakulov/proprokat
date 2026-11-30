import type { Metadata } from 'next'
import { Roboto } from 'next/font/google'
import './styles/globals.css'
import { AppProvider } from './context/app.context'
import { WebSocketProvider } from './context/websocket.context'
import { LanguageProvider } from './i18n/LanguageProvider'
import { InlineReferenceModal } from './components/reference/inlineReferenceModal/inlineReferenceModal'
import { PereodicsListWindow } from './components/windows/pereodicsListWindow/pereodicsListWindow'
import { APP_LOCALE } from './config/locale'
import { LANG_STORAGE_KEY } from './i18n/language'
import { theme } from './theme/theme'
import { THEME_STORAGE_KEY } from './theme/colorScheme'
import { ThemeProvider } from './theme/ThemeProvider'

const bootScript = `try{var l=localStorage.getItem(${JSON.stringify(LANG_STORAGE_KEY)});if(l==="ru"||l==="uz"){window.__KORD_LANG=l;}}catch(e){}try{var t=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});if(t==="dark"||t==="light"){document.documentElement.setAttribute("data-theme",t);document.documentElement.style.colorScheme=t;}}catch(e){}`

const roboto = Roboto({ subsets: ['cyrillic', 'latin'], weight: ['300', '400', '500', '700'] })

export const metadata: Metadata = {
  title: theme.instanceName,
  description: 'Kord ERP - Mebers',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const cssVars = {
    ['--primary' as any]: theme.primary,
    ['--header-bg' as any]: theme.headerBg,
    ['--header-text' as any]: theme.headerText,
  } as React.CSSProperties
  return (
    <html lang={APP_LOCALE} suppressHydrationWarning>
        <head>
          <script dangerouslySetInnerHTML={{ __html: bootScript }} />
        </head>
        <body className={roboto.className} style={cssVars}>
          <ThemeProvider>
            <LanguageProvider>
              <AppProvider>
                <WebSocketProvider>
                  {children}
                  <InlineReferenceModal />
                  <PereodicsListWindow />
                </WebSocketProvider>
              </AppProvider>
            </LanguageProvider>
          </ThemeProvider>
        </body>
    </html>
  )
}

