
import { useEffect, useMemo } from 'react';
import {
  Link,
  useLocation,
  useSearchParams,
} from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  SlidersHorizontal,
  Map as MapIcon,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import {
  searchTours,
  filtersFromParams,
  emptyFilters,
  useFavorites,
  useCompare,
  type Filters,
} from '../lib/hooks';
import { TourCard } from '../components/TourCard';
import {
  Spinner,
  Empty,
  ErrorBox,
  PageHeader,
  Field,
} from '../components/ui';
import {
  CATEGORIES,
  type Destination,
} from '../lib/types';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { AssistantWidget } from '../components/Assistant';

const FILTER_STORAGE_KEY = 'tourlink_filters';

function getSavedFilters() {
  try {
    return sessionStorage.getItem(FILTER_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveFilters(search: string) {
  try {
    if (search) {
      sessionStorage.setItem(FILTER_STORAGE_KEY, search);
    } else {
      sessionStorage.removeItem(FILTER_STORAGE_KEY);
    }
  } catch {
    return;
  }
}

export default function Tours() {
  const { t } = useTranslation();
  const location = useLocation();
  const { session } = useAuth();
  const toast = useToast();

  const [params, setParams] = useSearchParams(
    location.search
      ? undefined
      : getSavedFilters()
  );

  const searchString = params.toString();

  const f = useMemo(
    () => filtersFromParams(params),
    [searchString]
  );

  useEffect(() => {
    saveFilters(searchString);
  }, [searchString]);

  function setFilter(k: keyof Filters, value: string) {
    setParams(
      previous => {
        const next = new URLSearchParams(previous);

        if (value.trim()) {
          next.set(k, value);
        } else {
          next.delete(k);
        }

        return next;
      },
      { replace: true }
    );
  }

  function clearFilters() {
    saveFilters('');
    setParams({}, { replace: true });
  }

  function changeCountry(country: string) {
    setParams(
      previous => {
        const next = new URLSearchParams(previous);

        if (country) {
          next.set('country', country);
        } else {
          next.delete('country');
        }

        next.delete('city');

        return next;
      },
      { replace: true }
    );
  }

  function selectDestination(city: string) {
    setParams(
      previous => {
        const next = new URLSearchParams(previous);

        next.delete('q');
        next.delete('country');
        next.set('city', city);

        return next;
      },
      { replace: true }
    );
  }

  const fav = useFavorites();
  const cmp = useCompare();

  const tours = useQuery({
    queryKey: ['tours', f],
    queryFn: () => searchTours(f, 60),
  });

  const dests = useQuery({
    queryKey: ['dests'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('destinations')
        .select('*')
        .order('country')
        .order('city');

      if (error) throw error;

      return data as Destination[];
    },
  });

  const agencies = useQuery({
    queryKey: ['agencies-list'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agencies')
        .select('id,name')
        .eq('status', 'approved')
        .order('name');

      if (error) throw error;

      return data as {
        id: string;
        name: string;
      }[];
    },
  });

  const entities = useQuery({
    queryKey: ['entities', f.q],
    enabled: f.q.trim().length >= 2,
    queryFn: async () => {
      const { data, error } = await supabase.rpc(
        'search_entities',
        { p_q: f.q }
      );

      if (error) throw error;

      return data as {
        entity_type: string;
        entity_id: string;
        title: string;
        subtitle: string;
        tour_count: number;
      }[];
    },
  });

  const countries = [
    ...new Set(dests.data?.map(d => d.country) ?? []),
  ];

  const cities = [
    ...new Set(
      dests.data
        ?.filter(d => !f.country || d.country === f.country)
        .map(d => d.city) ?? []
    ),
  ];

  const activeCount = Object.entries(f).filter(
    ([key, value]) =>
      Boolean(value) &&
      key !== 'sort' &&
      key !== 'q'
  ).length;

  const mapQs = searchString;

  async function onFav(id: string) {
    if (!session) {
      toast.err(t('login_required'));
      return;
    }

    try {
      await fav.toggle(id);
    } catch (error) {
      toast.err((error as Error).message);
    }
  }

  const inp = (
    key: keyof Filters,
    type = 'text',
    placeholder = ''
  ) => (
    <input
      className="input"
      type={type}
      placeholder={placeholder}
      value={f[key] ?? ''}
      onChange={event =>
        setFilter(key, event.target.value)
      }
    />
  );

  const destinationsFound =
    entities.data?.filter(
      entity => entity.entity_type === 'destination'
    ) ?? [];

  const agenciesFound =
    entities.data?.filter(
      entity => entity.entity_type === 'agency'
    ) ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10">
      <PageHeader
        title={t('nav_tours')}
        sub={t('catalog_sub')}
        right={
          <Link
            to={`/explore-map?${mapQs}`}
            className="btn btn-ghost"
          >
            <MapIcon className="h-4 w-4" />
            {t('show_on_map')}
          </Link>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
        <aside
          className="card h-fit space-y-3 p-4 lg:sticky lg:top-24"
          aria-label={t('filters')}
        >
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-2xl">
              <SlidersHorizontal className="h-4 w-4" />
              {t('filters')}

              {activeCount > 0 && (
                <span className="chip">
                  {activeCount}
                </span>
              )}
            </h2>

            {(activeCount > 0 || f.q || f.sort) && (
              <button
                type="button"
                className="text-xs underline"
                onClick={clearFilters}
              >
                {t('clear')}
              </button>
            )}
          </div>

          <Field label={t('search')}>
            {inp('q', 'search', t('search_ph'))}
          </Field>

          <Field label={t('country')}>
            <select
              className="input"
              value={f.country}
              onChange={event =>
                changeCountry(event.target.value)
              }
            >
              <option value="">{t('any')}</option>

              {countries.map(country => (
                <option
                  key={country}
                  value={country}
                >
                  {country}
                </option>
              ))}
            </select>
          </Field>

          <Field label={t('city')}>
            <select
              className="input"
              value={f.city}
              onChange={event =>
                setFilter('city', event.target.value)
              }
            >
              <option value="">{t('any')}</option>

              {f.city && !cities.includes(f.city) && (
                <option value={f.city}>
                  {f.city}
                </option>
              )}

              {cities.map(city => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </Field>

          <Field label={t('agency')}>
            <select
              className="input"
              value={f.agency}
              onChange={event =>
                setFilter('agency', event.target.value)
              }
            >
              <option value="">{t('any')}</option>

              {agencies.data?.map(agency => (
                <option
                  key={agency.id}
                  value={agency.id}
                >
                  {agency.name}
                </option>
              ))}
            </select>
          </Field>

          <Field label={t('category')}>
            <select
              className="input"
              value={f.category}
              onChange={event =>
                setFilter('category', event.target.value)
              }
            >
              <option value="">{t('any')}</option>

              {CATEGORIES.map(category => (
                <option
                  key={category}
                  value={category}
                >
                  {t('cat_' + category)}
                </option>
              ))}
            </select>
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <Field label={t('price_min')}>
              {inp('minPrice', 'number')}
            </Field>

            <Field label={t('price_max')}>
              {inp('maxPrice', 'number')}
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Field label={t('days_min')}>
              {inp('minDays', 'number')}
            </Field>

            <Field label={t('days_max')}>
              {inp('maxDays', 'number')}
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Field label={t('date_from')}>
              {inp('from', 'date')}
            </Field>

            <Field label={t('date_to')}>
              {inp('to', 'date')}
            </Field>
          </div>

          <Field label={t('seats_min')}>
            {inp('seats', 'number')}
          </Field>

          <Field label={t('rating_min')}>
            <select
              className="input"
              value={f.rating}
              onChange={event =>
                setFilter('rating', event.target.value)
              }
            >
              <option value="">{t('any')}</option>

              {[3, 4, 4.5].map(rating => (
                <option
                  key={rating}
                  value={rating}
                >
                  {rating}+
                </option>
              ))}
            </select>
          </Field>
        </aside>

        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <p
              className="text-sm text-mute"
              aria-live="polite"
            >
              {tours.data
                ? t('results_n', {
                    count: tours.data.length,
                  })
                : ''}
            </p>

            <label className="flex items-center gap-2 text-sm">
              {t('sort')}

              <select
                className="input !w-auto"
                value={f.sort}
                onChange={event =>
                  setFilter('sort', event.target.value)
                }
              >
                <option value="">
                  {t('sort_new')}
                </option>

                <option value="price_asc">
                  {t('sort_price_asc')}
                </option>

                <option value="price_desc">
                  {t('sort_price_desc')}
                </option>

                <option value="duration_asc">
                  {t('sort_dur_asc')}
                </option>

                <option value="duration_desc">
                  {t('sort_dur_desc')}
                </option>

                <option value="date">
                  {t('sort_date')}
                </option>

                <option value="rating">
                  {t('sort_rating')}
                </option>
              </select>
            </label>
          </div>

          {f.q.trim().length >= 2 &&
            (destinationsFound.length > 0 ||
              agenciesFound.length > 0) && (
              <div className="card mb-6 space-y-3 p-4">
                {destinationsFound.length > 0 && (
                  <div>
                    <p className="label">
                      {t('ent_destinations')}
                    </p>

                    <div className="flex flex-wrap gap-2">
                      {destinationsFound.map(destination => (
                        <button
                          key={destination.entity_id}
                          type="button"
                          className="chip hover:bg-sage/40"
                          onClick={() =>
                            selectDestination(destination.title)
                          }
                        >
                          {destination.title} ·{' '}
                          {destination.subtitle} (
                          {destination.tour_count})
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {agenciesFound.length > 0 && (
                  <div>
                    <p className="label">
                      {t('ent_agencies')}
                    </p>

                    <div className="flex flex-wrap gap-2">
                      {agenciesFound.map(agency => (
                        <Link
                          key={agency.entity_id}
                          to={`/agencies/${agency.entity_id}`}
                          className="chip hover:bg-sage/40"
                        >
                          {agency.title} (
                          {agency.tour_count})
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

          {tours.isLoading ? (
            <Spinner label={t('loading')} />
          ) : tours.error ? (
            <ErrorBox
              message={(tours.error as Error).message}
              onRetry={() => tours.refetch()}
            />
          ) : !tours.data?.length ? (
            <Empty
              title={t('empty_tours')}
              hint={t('empty_tours_hint')}
              action={
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={clearFilters}
                >
                  <X className="h-4 w-4" />
                  {t('clear')}
                </button>
              }
            />
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {tours.data.map(tour => (
                <TourCard
                  key={tour.id}
                  t={tour}
                  fav={fav.ids.includes(tour.id)}
                  onFav={() => onFav(tour.id)}
                  onCompare={() => cmp.toggle(tour.id)}
                  inCompare={cmp.ids.includes(tour.id)}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {cmp.ids.length > 0 && (
        <div className="fixed bottom-4 left-1/2 z-[1400] flex -translate-x-1/2 items-center gap-3 rounded-full bg-forest px-5 py-3 text-cream shadow-soft">
          <span className="text-sm">
            {t('compare_n', {
              count: cmp.ids.length,
            })}
          </span>

          <Link
            to="/compare"
            className="btn btn-primary !py-1.5"
          >
            {t('compare')}
          </Link>

          <button
            type="button"
            onClick={cmp.clear}
            aria-label={t('clear')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <AssistantWidget />
    </div>
  );
}

export { emptyFilters };
