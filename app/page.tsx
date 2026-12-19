import { config } from '@/lib/config';
import Workspace from './workspace';
import Shell from './shell';

export const dynamic = 'force-dynamic';
export default function Home() {
  return <Workspace config={config()}><Shell /></Workspace>;
}
