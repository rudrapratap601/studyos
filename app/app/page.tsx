import type { Metadata } from 'next';
import { config } from '@/lib/config';
import Workspace from '../workspace';
import Shell from '../shell';
import { DsaProvider } from '../dsa/store';

// The workspace itself. Visitors arrive on the home page at "/"; signed-in users are sent straight here.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'StudyOS — Learning workspace',
  robots: { index: false, follow: false },
};
export default function App() {
  return <Workspace config={config()}><DsaProvider><Shell /></DsaProvider></Workspace>;
}
