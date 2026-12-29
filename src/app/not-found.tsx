import Link from 'next/link';
import { buttonClass } from '@/components/ui/Button';

export default function NotFound() {
  return (
    <main
      id="main"
      className="grid min-h-dvh place-items-center bg-cloth p-6 text-center text-white"
    >
      <div>
        <h1 className="text-5xl">This page folded</h1>
        <p className="mb-6 mt-2 text-cloth-mist">There is nothing at this address.</p>
        <Link href="/" className={buttonClass('chip', 'lg')}>
          Back to the start
        </Link>
      </div>
    </main>
  );
}
