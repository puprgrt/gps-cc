import type { Metadata } from 'next';
import { JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { ClientLayout } from '@/components/layout/ClientLayout';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'GPS-CC | Dinas PUPR Kabupaten Garut',
  description:
    'Sistem Informasi & AI Pelayanan Publik Terpadu Dinas Pekerjaan Umum dan Penataan Ruang Kabupaten Garut',
  openGraph: {
    title: 'GPS-CC Dashboard - GARUT PUBLIC SERVICE AI COMMAND CENTER',
    description:
      'Sistem Informasi & AI Pelayanan Publik Terpadu Dinas Pekerjaan Umum dan Penataan Ruang Kabupaten Garut',
  },
  icons: {
    icon: '/favicon.ico',
    shortcut: '/favicon.ico',
    apple: '/favicon.ico',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`light ${plusJakartaSans.variable} ${jetBrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body
        className={`${plusJakartaSans.className} min-h-screen antialiased dashboard-bg text-slate-900`}
        suppressHydrationWarning
      >
        <ClientLayout>{children}</ClientLayout>
      </body>
    </html>
  );
}
