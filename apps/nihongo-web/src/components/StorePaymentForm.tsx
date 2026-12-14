'use client';

import { useState } from 'react';
import { PaymentElement, useElements, useStripe } from '@stripe/react-stripe-js';
import { cardPaymentElementOptions } from '@/lib/stripe-client';

type StorePaymentFormProps = {
  returnPath: string;
  onSuccess: () => Promise<void>;
};

export default function StorePaymentForm({
  returnPath,
  onSuccess,
}: StorePaymentFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!stripe || !elements) return;

    setProcessing(true);
    setError('');
    try {
      const result = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: new URL(returnPath, window.location.origin).toString(),
        },
        redirect: 'if_required',
      });
      if (result.error) {
        setError(result.error.message ?? 'Thanh toán thất bại');
        return;
      }
      if (result.paymentIntent?.status === 'succeeded') {
        await onSuccess();
        return;
      }
      setError('Thanh toán đang được xử lý. Vui lòng kiểm tra thư viện sau ít phút.');
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Không thể xác nhận thanh toán',
      );
    } finally {
      setProcessing(false);
    }
  }

  return (
    <form className="store-payment-form" onSubmit={submit}>
      <PaymentElement options={cardPaymentElementOptions} />
      {error && <p className="store-error" role="alert">{error}</p>}
      <button className="btn btn-primary" type="submit" disabled={!stripe || processing}>
        {processing ? 'Đang xử lý...' : 'Thanh toán'}
      </button>
    </form>
  );
}
