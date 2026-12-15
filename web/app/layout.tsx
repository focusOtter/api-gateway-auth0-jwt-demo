import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Otter Ops · Demo 1',
  description: 'A live riverside field guide to Auth0 JWT authorization on Amazon API Gateway.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
