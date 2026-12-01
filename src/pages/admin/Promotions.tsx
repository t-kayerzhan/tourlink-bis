
import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Gift, Pencil, Plus, Power } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase, errMsg } from '../../lib/supabase';
import { useToast } from '../../lib/toast';
import {
  Empty,
  ErrorBox,
  Field,
  PageHeader,
  Spinner,
} from '../../components/ui';

type Promo = {
  id: string;
  agency_id: string;
  code: string;
  discount_percent: number;
  expires_on: string | null;
  active: boolean;
  is_public: boolean;
};

type Agency = {
  id: string;
  name: string;
  status: string;
};

type PromoForm = {
  id?: string;
  agencyId: string;
  code: string;
  discount: string;
  expires: string;
  active: boolean;
  isPublic: boolean;
};

export default function AdminPromotions() {
  const { i18n } = useTranslation();
  const ru = i18n.language.startsWith('ru');
  const toast = useToast();
  const qc = useQueryClient();

  const [form, setForm] = useState<PromoForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const agencies = useQuery({
    queryKey: ['admin-promo-agencies'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agencies')
        .select('id,name,status')
        .order('name');

      if (error) throw error;

      return data as Agency[];
    },
  });

  const promos = useQuery({
    queryKey: ['admin-promotions'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('promo_codes')
        .select(
          'id,agency_id,code,discount_percent,expires_on,active,is_public'
        )
        .order('code');

      if (error) throw error;

      return data as Promo[];
    },
  });

  function agencyName(id: string) {
    return (
      agencies.data?.find(agency => agency.id === id)?.name ??
      id
    );
  }

  function open(promo?: Promo) {
    setError('');

    if (promo) {
      setForm({
        id: promo.id,
        agencyId: promo.agency_id,
        code: promo.code,
        discount: String(promo.discount_percent),
        expires: promo.expires_on ?? '',
        active: promo.active,
        isPublic: promo.is_public,
      });

      return;
    }

    setForm({
      agencyId: '',
      code: '',
      discount: '10',
      expires: '',
      active: true,
      isPublic: true,
    });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!form || saving) return;

    const code = form.code.trim().toUpperCase();
    const discount = Number(form.discount);
    const today = new Date().toLocaleDateString('en-CA');

    if (!form.agencyId) {
      setError(
        ru ? 'Выберите агентство.' : 'Select an agency.'
      );
      return;
    }

    if (!/^[A-Z0-9_-]{3,32}$/.test(code)) {
      setError(
        ru
          ? 'Код должен содержать 3–32 символа: A–Z, 0–9, _ или -.'
          : 'Code must contain 3–32 characters: A–Z, 0–9, _ or -.'
      );
      return;
    }

    if (
      !Number.isInteger(discount) ||
      discount < 1 ||
      discount > 80
    ) {
      setError(
        ru
          ? 'Скидка должна быть от 1 до 80%.'
          : 'Discount must be between 1 and 80%.'
      );
      return;
    }

    if (form.expires && form.expires < today) {
      setError(
        ru
          ? 'Дата окончания не может быть в прошлом.'
          : 'Expiration date cannot be in the past.'
      );
      return;
    }

    setSaving(true);
    setError('');

    const values = {
      agency_id: form.agencyId,
      code,
      discount_percent: discount,
      expires_on: form.expires || null,
      active: form.active,
      is_public: form.isPublic,
    };

    const result = form.id
      ? await supabase
          .from('promo_codes')
          .update(values)
          .eq('id', form.id)
          .select('id')
          .single()
      : await supabase
          .from('promo_codes')
          .insert(values)
          .select('id')
          .single();

    setSaving(false);

    if (result.error) {
      setError(
        result.error.code === '23505'
          ? ru
            ? 'Промокод с таким названием уже существует.'
            : 'A promo code with this name already exists.'
          : errMsg(result.error)
      );
      return;
    }

    setForm(null);

    await Promise.all([
      qc.invalidateQueries({
        queryKey: ['admin-promotions'],
      }),
      qc.invalidateQueries({
        queryKey: ['agency-promotions'],
      }),
      qc.invalidateQueries({
        queryKey: ['public-promotions'],
      }),
    ]);

    toast.ok(ru ? 'Промокод сохранён' : 'Promo code saved');
  }

  async function toggle(promo: Promo) {
    const { error } = await supabase
      .from('promo_codes')
      .update({ active: !promo.active })
      .eq('id', promo.id)
      .select('id')
      .single();

    if (error) {
      toast.err(errMsg(error));
      return;
    }

    await Promise.all([
      qc.invalidateQueries({
        queryKey: ['admin-promotions'],
      }),
      qc.invalidateQueries({
        queryKey: ['agency-promotions'],
      }),
      qc.invalidateQueries({
        queryKey: ['public-promotions'],
      }),
    ]);

    toast.ok(
      ru ? 'Статус обновлён' : 'Status updated'
    );
  }

  return (
    <div>
      <PageHeader
        title={ru ? 'Управление промокодами' : 'Manage Promotions'}
        sub={
          ru
            ? 'Промокоды всех агентств TourLink.'
            : 'Promo codes from all TourLink agencies.'
        }
        right={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => open()}
          >
            <Plus className="h-4 w-4" />
            {ru ? 'Новый промокод' : 'New Promo Code'}
          </button>
        }
      />

      {form && (
        <div className="card mb-6 p-5">
          <h2 className="mb-4 font-serif text-2xl">
            {form.id
              ? ru ? 'Редактировать промокод' : 'Edit Promo Code'
              : ru ? 'Создать промокод' : 'Create Promo Code'}
          </h2>

          <form
            className="space-y-4"
            onSubmit={save}
          >
            <Field label={ru ? 'Агентство' : 'Agency'}>
              <select
                className="input"
                value={form.agencyId}
                onChange={event =>
                  setForm({
                    ...form,
                    agencyId: event.target.value,
                  })
                }
                required
              >
                <option value="">
                  {ru ? 'Выберите агентство' : 'Select agency'}
                </option>

                {agencies.data?.map(agency => (
                  <option key={agency.id} value={agency.id}>
                    {agency.name}
                    {agency.status !== 'approved'
                      ? ` (${agency.status})`
                      : ''}
                  </option>
                ))}
              </select>
            </Field>

            <Field label={ru ? 'Промокод' : 'Promo Code'}>
              <input
                className="input"
                value={form.code}
                maxLength={32}
                onChange={event =>
                  setForm({
                    ...form,
                    code: event.target.value.toUpperCase(),
                  })
                }
                placeholder="WELCOME10"
                required
              />
            </Field>

            <Field label={ru ? 'Скидка (%)' : 'Discount (%)'}>
              <input
                className="input"
                type="number"
                min={1}
                max={80}
                step={1}
                value={form.discount}
                onChange={event =>
                  setForm({
                    ...form,
                    discount: event.target.value,
                  })
                }
                required
              />
            </Field>

            <Field label={ru ? 'Дата окончания' : 'Expiration Date'}>
              <input
                className="input"
                type="date"
                value={form.expires}
                onChange={event =>
                  setForm({
                    ...form,
                    expires: event.target.value,
                  })
                }
              />
            </Field>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.active}
                onChange={event =>
                  setForm({
                    ...form,
                    active: event.target.checked,
                  })
                }
              />
              {ru ? 'Активный' : 'Active'}
            </label>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.isPublic}
                onChange={event =>
                  setForm({
                    ...form,
                    isPublic: event.target.checked,
                  })
                }
              />
              {ru
                ? 'Показывать туристам в разделе «Акции»'
                : 'Show to tourists in Special Offers'}
            </label>

            {error && (
              <p role="alert" className="text-sm text-terra">
                {error}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
              >
                {saving
                  ? ru ? 'Сохранение...' : 'Saving...'
                  : ru ? 'Сохранить' : 'Save'}
              </button>

              <button
                type="button"
                className="btn btn-ghost"
                disabled={saving}
                onClick={() => setForm(null)}
              >
                {ru ? 'Отмена' : 'Cancel'}
              </button>
            </div>
          </form>
        </div>
      )}

      {agencies.isLoading || promos.isLoading ? (
        <Spinner />
      ) : agencies.error || promos.error ? (
        <ErrorBox
          message={errMsg(
            agencies.error || promos.error
          )}
        />
      ) : !promos.data?.length ? (
        <Empty
          title={
            ru
              ? 'Промокодов пока нет'
              : 'No promo codes yet'
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {promos.data.map(promo => (
            <div
              key={promo.id}
              className="card space-y-3 p-5"
            >
              <div className="flex items-center justify-between gap-2">
                <Gift className="h-5 w-5 text-terra" />

                <span className="rounded-full bg-sage/30 px-3 py-1 font-semibold">
                  −{promo.discount_percent}%
                </span>
              </div>

              <h3 className="font-mono text-xl font-bold">
                {promo.code}
              </h3>

              <p className="text-sm">
                <strong>
                  {ru ? 'Агентство' : 'Agency'}:
                </strong>{' '}
                {agencyName(promo.agency_id)}
              </p>

              <p className="text-sm text-mute">
                {ru ? 'До' : 'Expires'}:{' '}
                {promo.expires_on ||
                  (ru ? 'Без срока' : 'No expiration')}
              </p>

              <p className="text-sm">
                {promo.active
                  ? ru ? 'Активный' : 'Active'
                  : ru ? 'Выключен' : 'Disabled'}
                {' · '}
                {promo.is_public
                  ? ru ? 'Публичный' : 'Public'
                  : ru ? 'Приватный' : 'Private'}
              </p>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => open(promo)}
                >
                  <Pencil className="h-4 w-4" />
                  {ru ? 'Изменить' : 'Edit'}
                </button>

                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => toggle(promo)}
                >
                  <Power className="h-4 w-4" />
                  {promo.active
                    ? ru ? 'Отключить' : 'Disable'
                    : ru ? 'Включить' : 'Enable'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
