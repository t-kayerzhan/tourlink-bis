
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Gift } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase, errMsg } from '../lib/supabase';
import {
  Spinner,
  ErrorBox,
  Empty,
  PageHeader,
} from '../components/ui';

type PublicPromo = {
  id: string;
  code: string;
  discount_percent: number;
  expires_on: string | null;
  agency_id: string;
  agency_name: string;
};

export default function Offers() {
  const { i18n } = useTranslation();
  const ru = i18n.language.startsWith('ru');

  const q = useQuery({
    queryKey: ['public-promotions'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc(
        'list_public_promos'
      );

      if (error) throw error;

      return data as PublicPromo[];
    },
  });

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      window.prompt(
        ru ? 'Скопируйте промокод:' : 'Copy promo code:',
        code
      );
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <PageHeader
        title={
          ru
            ? 'Специальные предложения'
            : 'Special Offers'
        }
        sub={
          ru
            ? 'Действующие промокоды агентств TourLink.'
            : 'Current promo codes from TourLink agencies.'
        }
      />

      {q.isLoading ? (
        <Spinner />
      ) : q.error ? (
        <ErrorBox message={errMsg(q.error)} />
      ) : !q.data?.length ? (
        <Empty
          title={
            ru
              ? 'Сейчас нет публичных акций'
              : 'No public offers at the moment'
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {q.data.map(promo => (
            <div
              key={promo.id}
              className="card space-y-3 p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <Gift className="h-6 w-6 text-terra" />

                <strong className="font-serif text-3xl text-terra">
                  −{promo.discount_percent}%
                </strong>
              </div>

              <h2 className="font-mono text-xl font-semibold">
                {promo.code}
              </h2>

              <p className="text-sm">
                {ru ? 'Агентство' : 'Agency'}:{' '}
                {promo.agency_name}
              </p>

              <p className="text-sm text-mute">
                {ru ? 'Действует до' : 'Valid until'}:{' '}
                {promo.expires_on ||
                  (ru ? 'Без срока' : 'No expiration')}
              </p>

              <p className="text-sm text-mute">
                {ru
                  ? 'Промокод действует только для туров этого агентства. Введите код при бронировании.'
                  : 'This code applies only to this agency’s tours. Enter it during booking.'}
              </p>

              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => copyCode(promo.code)}
              >
                {ru ? 'Копировать код' : 'Copy code'}
              </button>

              <Link
                className="btn btn-primary"
                to={`/tours?agency=${encodeURIComponent(
                  promo.agency_id
                )}`}
              >
                {ru ? 'Смотреть туры' : 'Browse tours'}
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
