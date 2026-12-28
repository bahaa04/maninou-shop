import { useEffect, useRef, type ReactNode } from 'react';
import { IconX } from '@tabler/icons-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/format';
import { Button } from './Button';

function useNativeDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return ref;
}

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
  sheet,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  sheet?: boolean;
}) {
  const ref = useNativeDialog(open);
  const { t } = useTranslation();
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === ref.current && onClose()}
      className={cn(
        'max-w-none overflow-hidden bg-white p-0 text-ridge backdrop:bg-[rgb(74_20_8/0.72)] open:flex open:flex-col',
        sheet
          ? cn('drawer ms-auto me-0 my-0 h-dvh max-h-dvh', wide ? 'w-[min(52rem,100vw)]' : 'w-[min(27rem,100vw)]')
          : cn('m-auto max-h-[calc(100dvh-2rem)]', wide ? 'w-[min(52rem,calc(100vw-2rem))]' : 'w-[min(31rem,calc(100vw-2rem))]'),
      )}
    >
      {open && (
        <>
          <div className="flex items-center justify-between gap-4 border-b border-line py-3 ps-6 pe-3">
            <h2 className="text-lg font-semibold">{title}</h2>
            <button type="button" onClick={onClose} aria-label={t('common.close')} className="grid size-11 place-items-center rounded-[3px] hover:bg-chalk">
              <IconX className="size-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-5">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-3 border-t border-line px-6 py-4">{footer}</div>}
        </>
      )}
    </dialog>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  body,
  action,
  busy,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  body: ReactNode;
  action: string;
  busy?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button look="quiet" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button onClick={onConfirm} disabled={busy}>
            {action}
          </Button>
        </>
      }
    >
      <p className="text-soft">{body}</p>
    </Dialog>
  );
}
