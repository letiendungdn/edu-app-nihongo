import { Suspense } from 'react';
import StoreCartView from '@/views/StoreCartView';

export const metadata = { title: 'Giỏ hàng — Nihongo Learn' };

export default function Page() {
  return (
    <Suspense fallback={<div className="page-loading">Đang tải giỏ hàng...</div>}>
      <StoreCartView />
    </Suspense>
  );
}
