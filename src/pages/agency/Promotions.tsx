
import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Gift, Pencil, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase, errMsg } from '../../lib/supabase';
import { useAuth } from '../../lib/auth';
import { useToast } from '../../lib/toast';
import {
  Empty,
  ErrorBox,
  Field,
  Modal,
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

type PromoForm = {
  id?: string;
  code: string;
  discount: string;
  expires: string;
  active: boolean;
  isPublic: boolean;
};

const initial: PromoForm = {
  code: '',
  discount: '10',
  expires: '',
  active: true,
  isPublic: true,
};

export default function Promotions() {
  const { i18n } = useTranslation();
  const ru = i18n.language.startsWith('ru');
  const { agency } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();

  const [form, setForm] = useState<PromoForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const promos = useQuery({
    queryKey: ['agency-promotions', agency?.id],
    enabled: Boolean(agency?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('promo_codes')
        .select(
          'id,agency_id,code,discount_percent,expires_on,active,is_public'
        )
        .eq('agency_id', agency!.id)
        .order('code');

      if (error) throw error;

      return data as Promo[];
    },
  });

  function open(promo?: Promo) {
    setError('');

    if (promo) {
      setForm({
        id: promo.id,
        code: promo.code,
        discount: String(promo.discount_percent),
        expires: promo.expires_on ?? '',
        active: promo.active,
        isPublic: promo.is_public,
      });
    } else {
      setForm({ ...initial });
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();

    if (!agency?.id || !form || saving) return;

    const code = form.code.trim().toUpperCase();
    const discount = Number(form.discount);
    const today = new Date().toLocaleDateString('en-CA');

    if (!/^[A-Z0-9_-]{3,32}$/.test(code)) {
      setError(
        ru
          ? 'Код: от 3 до 32 символов (A–Z, 0–9, _ или -).'
          : 'Code: 3–32 characters (A–Z, 0–9, _ or -).'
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
          ? 'Срок действия не может быть в прошлом.'
          : 'Expiration date cannot be in the past.'
      );
      return;
    }

    setSaving(true);
    setError('');

    const values = {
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
          .eq('agency_id', agency.id)
          .select('id')
          .single()
      : await supabase
          .from('promo_codes')
          .insert({
            ...values,
            agency_id: agency.id,
          })
          .select('id')
          .single();

    setSaving(false);

    if (result.error) {
      setError(
        result.error.code === '23505'
          ? ru
            ? 'Такой промокод уже существует.'
            : 'This promo code already exists.'
          : errMsg(result.error)
      );
      return;
    }

    setForm(null);

    qc.invalidateQueries({
      queryKey: ['agency-promotions', agency.id],
    });

    qc.invalidateQueries({
      queryKey: ['public-promotions'],
    });

    toast.ok(
      ru ? 'Промокод сохранён' : 'Promotion saved'
    );
  }

  async function toggle(promo: Promo) {
    if (!agency?.id) return;

    const { error } = await supabase
      .from('promo_codes')
      .update({ active: !promo.active })
      .eq('id', promo.id)
      .eq('agency_id', agency.id);

    if (error) {
      toast.err(errMsg(error));
      return;
    }

    qc.invalidateQueries({
      queryKey: ['agency-promotions', agency.id],
    });

    qc.invalidateQueries({
      queryKey: ['public-promotions'],
    });
  }

  return (
    <div>
      <PageHeader
        title={ru ? 'Промокоды' : 'Promotions'}
        sub={
          ru
            ? 'Создавай скидки для туров своего агентства.'
            : 'Create discounts for your agency tours.'
        }
        right={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => open()}
          >
            <Plus className="h-4 w-4" />
            {ru ? 'Новый промокод' : 'New promo code'}
          </button>
        }
      />

      <p className="mb-5 rounded-xl bg-sage/20 p-3 text-sm">
        {ru
          ? 'Промокоды действуют только для туров твоего агентства. Публичные акции видны туристам.'
          : 'Promo codes apply only to your agency tours. Public promotions are visible to tourists.'}
      </p>

      {promos.isLoading ? (
        <Spinner />
      ) : promos.error ? (
        <ErrorBox message={errMsg(promos.error)} />
      ) : !promos.data?.length ? (
        <Empty
          title={
            ru
              ? 'Промокодов пока нет'
              : 'No promo codes yet'
          }
          action={
            <button
              className="btn btn-primary"
              onClick={() => open()}
            >
              <Gift className="h-4 w-4" />
              {ru ? 'Создать' : 'Create'}
            </button>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {promos.data.map(promo => (
            <div
              key={promo.id}
              className="card space-y-3 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-lg font-bold">
                  {promo.code}
                </span>

                <span className="rounded-full bg-sage/30 px-3 py-1 text-sm font-semibold">
                  −{promo.discount_percent}%
                </span>
              </div>

              <p className="text-sm text-mute">
                {ru ? 'До' : 'Expires'}:{' '}
                {promo.expires_on ||
                  (ru ? 'Без срока' : 'No expiration')}
              </p>

              <p className="text-sm">
                {promo.active
                  ? ru ? 'Активный' : 'Active'
                  : ru ? 'Выключен' : 'Inactive'}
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
                  {promo.active
                    ? ru ? 'Отключить' : 'Disable'
                    : ru ? 'Включить' : 'Enable'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(form)}
        onClose={() => {
          if (!saving) setForm(null);
        }}
        title={
          ru
            ? form?.id
              ? 'Изменить промокод'
              : 'Создать промокод'
            : form?.id
              ? 'Edit promo code'
              : 'Create promo code'
        }
      >
        {form && (
          <form
            className="space-y-3"
            onSubmit={save}
          >
            <Field label={ru ? 'Промокод' : 'Promo code'}>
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
                required
                placeholder="SUMMER15"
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

            <Field
              label={
                ru
                  ? 'Срок действия (необязательно)'
                  : 'Expiration date (optional)'
              }
            >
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
              {ru ? 'Активен' : 'Active'}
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
                ? 'Показывать туристам на странице акций'
                : 'Show to tourists on the offers page'}
            </label>

            {error && (
              <p
                role="alert"
                className="text-sm text-terra"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="btn btn-primary w-full"
            >
              {saving
                ? ru ? 'Сохранение...' : 'Saving...'
                : ru ? 'Сохранить' : 'Save'}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
