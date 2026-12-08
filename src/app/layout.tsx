import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Volunteer Management System',
  description: 'Volunteer activities of the UNICEF Country Office in Belarus',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
