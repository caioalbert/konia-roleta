import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'

const inter = localFont({ src: './fonts/inter.woff2', weight: '100 900', display: 'swap' })

export const metadata: Metadata = {
  title: 'Sorteio Konia',
  description: 'Roleta para sortear nomes, com o Koniano em 3D.',
  generator: 'v0.app',
  icons: {
    icon: { url: '/konia-favicon.png', type: 'image/png', sizes: '32x32' },
    apple: { url: '/konia-apple-icon.png', sizes: '180x180', type: 'image/png' },
  },
}

export const viewport: Viewport = {
  // a identidade aprovada é clara; sem isto, campos ficam escuros no modo noturno
  colorScheme: 'light',
  themeColor: 'white',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt-BR" className="light">
      <body className={`${inter.className} antialiased`}>
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
