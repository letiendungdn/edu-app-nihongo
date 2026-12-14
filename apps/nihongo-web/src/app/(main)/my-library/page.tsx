import { Suspense } from 'react';
import MyDigitalLibraryView from '@/views/MyDigitalLibraryView';

export const metadata = { title: 'Thư viện đã mua — Nihongo Learn' };

export default function Page() {
  return (
    <Suspense fallback={<div className="page-loading">Đang tải thư viện...</div>}>
      <MyDigitalLibraryView />
    </Suspense>
  );
}
