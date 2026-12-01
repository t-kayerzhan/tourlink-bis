
import { useState } from 'react';
import { Eye, X, Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';

type AuditDetailsProps = {
  details: unknown;
};

function formatDetails(details: unknown): string {
  if (details === null || details === undefined) {
    return '{}';
  }

  if (typeof details === 'string') {
    try {
      return JSON.stringify(JSON.parse(details), null, 2);
    } catch {
      return details;
    }
  }

  return JSON.stringify(details, null, 2) ?? '{}';
}

export function AuditDetails({ details }: AuditDetailsProps) {
  const { i18n } = useTranslation();
  const ru = i18n.language.startsWith('ru');
  const [open, setOpen] = useState(false);

  const formatted = formatDetails(details);
  const preview = formatted.replace(/\s+/g, ' ').slice(0, 65);

  return (
    <>
      <div className="flex min-w-0 items-center gap-2">
        <span
          className="block max-w-[200px] truncate font-mono text-xs"
          title={formatted}
        >
          {preview}
          {formatted.replace(/\s+/g, ' ').length > 65 ? '...' : ''}
        </span>

        <button
          type="button"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sand px-2 py-1 text-xs hover:bg-sand"
          onClick={() => setOpen(true)}
        >
          <Eye className="h-3.5 w-3.5" />
          {ru ? 'Подробнее' : 'Details'}
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/50 p-4"
          role="presentation"
          onMouseDown={event => {
            if (event.target === event.currentTarget) {
              setOpen(false);
            }
          }}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-sand bg-cream p-5 text-forest shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-label={ru ? 'Детали действия' : 'Action details'}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-serif text-2xl">
                {ru ? 'Детали действия' : 'Action Details'}
              </h2>

              <button
                type="button"
                className="btn btn-ghost !px-2"
                onClick={() => setOpen(false)}
                aria-label={ru ? 'Закрыть' : 'Close'}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mb-3 text-sm text-mute">
              {ru
                ? 'Полная информация, записанная в журнал аудита.'
                : 'Full information recorded in the audit log.'}
            </p>

            <pre className="max-h-[55vh] overflow-auto whitespace-pre-wrap break-all rounded-xl border border-sand bg-sand/30 p-4 font-mono text-sm">
              {formatted}
            </pre>

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(formatted);
                  } catch {
                    window.prompt(
                      ru ? 'Скопируйте данные:' : 'Copy details:',
                      formatted
                    );
                  }
                }}
              >
                <Copy className="h-4 w-4" />
                {ru ? 'Копировать' : 'Copy'}
              </button>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setOpen(false)}
              >
                {ru ? 'Закрыть' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
