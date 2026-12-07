"use client";

import {
  ButtonHTMLAttributes, ReactNode, cloneElement, createContext, isValidElement, useCallback, useContext, useEffect,
  useId, useRef, useState,
} from "react";
import { AlertTriangle, CheckCircle2, ImagePlus, Info, Search, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/app/context/AuthContext";
import personName from "@/app/utils/personName";
import styles from "./ui.module.css";

export { styles as ui };
export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");

type Variant = "primary" | "secondary" | "ghost" | "danger";

export const buttonClass = (variant: Variant = "primary", small = false) =>
  cx(styles.button, styles[variant], small && styles.small);

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  small?: boolean;
  busy?: boolean;
}

export function Button({ variant = "primary", small, busy, disabled, className, children, ...rest }: ButtonProps) {
  return (
    <button type="button" {...rest} disabled={disabled || busy} className={cx(buttonClass(variant, small), className)}>
      {busy && <span className={styles.spinner} aria-hidden />}
      {children}
    </button>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  danger?: boolean;
}

export function IconButton({ label, danger, className, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx(styles.iconButton, danger && styles.iconDanger, className)}
    />
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className={styles.pageHeader}>
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className={styles.actions}>{children}</div>}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder }: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const { t } = useTranslation("common");
  const label = placeholder ?? t("searchbar.search_placeholder");
  return (
    <div className={styles.search}>
      <Search size={18} aria-hidden />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={label} aria-label={label} />
    </div>
  );
}

export function Chips<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div className={styles.chips} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className={styles.chip} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// `children` is one input, select or textarea: it gets the id the label points to.
export function Field({ label, error, hint, children }: {
  label: string;
  error?: string | null;
  hint?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  const described = `${id}-d`;
  return (
    <div className={styles.field}>
      <label htmlFor={id}>{label}</label>
      {isValidElement<Record<string, unknown>>(children)
        ? cloneElement(children, { id, "aria-invalid": Boolean(error), "aria-describedby": error || hint ? described : undefined })
        : children}
      {(error || hint) && (
        <div id={described}>
          {error && <p className={styles.fieldError} role="alert">{error}</p>}
          {hint && <div className={styles.hint}>{hint}</div>}
        </div>
      )}
    </div>
  );
}

export type Tone = "ok" | "warn" | "danger" | "info" | "neutral";
const TONES: Record<Tone, string> = {
  ok: styles.toneOk, warn: styles.toneWarn, danger: styles.toneDanger, info: styles.toneInfo, neutral: styles.toneNeutral,
};

export function Badge({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={cx(styles.badge, TONES[tone])}>{children}</span>;
}

export function Alert({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  const Icon = tone === "ok" ? CheckCircle2 : tone === "info" || tone === "neutral" ? Info : AlertTriangle;
  return (
    <div className={cx(styles.alert, TONES[tone], className)} role={tone === "danger" ? "alert" : "status"}>
      <Icon size={18} aria-hidden />
      <div>{children}</div>
    </div>
  );
}

export function EmptyState({ icon, title, text, children }: {
  icon?: ReactNode;
  title: string;
  text?: string;
  children?: ReactNode;
}) {
  return (
    <div className={styles.empty}>
      {icon}
      <strong>{title}</strong>
      {text && <p>{text}</p>}
      {children}
    </div>
  );
}

export function Skeleton({ height = 120 }: { height?: number }) {
  return <div className={styles.skeleton} style={{ height }} aria-hidden />;
}

export function Spinner() {
  return <span className={styles.spinner} aria-hidden />;
}

interface Named {
  first_name: string;
  last_name: string;
  username: string;
  image?: string | null;
}

export function Avatar({ person, size = 36 }: { person: Named; size?: number }) {
  const [broken, setBroken] = useState(false);
  const initials = personName(person).split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
  return (
    <span className={styles.avatar} style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden>
      {person.image && !broken ? <img src={person.image} alt="" onError={() => setBroken(true)} /> : initials}
    </span>
  );
}

export function Modal({ title, onClose, wide, children }: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation("common");
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);
  const titleId = useId();

  // <dialog> gives the focus trap, Escape and the top layer.
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    // not on the close button, where it would land by default
    (dialog?.querySelector<HTMLElement>("form input:not([type=file]), form select, form textarea") ?? dialog)?.focus();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      className={cx(styles.modal, wide && styles.modalWide)}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // only a press that both starts and ends on the backdrop closes it
      onMouseDown={(e) => { pressedOutside.current = e.target === ref.current; }}
      onClick={(e) => { if (pressedOutside.current && e.target === ref.current) onClose(); }}
    >
      <div className={styles.modalHeader}>
        <h2 id={titleId}>{title}</h2>
        <IconButton label={t("common.close")} onClick={onClose}><X size={20} /></IconButton>
      </div>
      <div className={styles.modalBody}>{children}</div>
    </dialog>
  );
}

export function ConfirmModal({ title, message, confirmLabel, onConfirm, onClose }: {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation("common");
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const confirm = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      console.error(err);
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <Modal title={title} onClose={onClose}>
      <p>{message}</p>
      {user?.demo && <Alert tone="info">{t("demo.no_delete")}</Alert>}
      {failed && <Alert tone="danger">{t("common.action_failed")}</Alert>}
      <div className={styles.formActions}>
        <Button variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
        <Button variant="danger" busy={busy} disabled={user?.demo} onClick={confirm}>{confirmLabel}</Button>
      </div>
    </Modal>
  );
}

// Same setting as the API, which loses files at every restart on a free server.
export const NO_UPLOADS = process.env.NEXT_PUBLIC_UPLOADS === "False"; // a host without a disk
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // same limit as the API

export function ImagePicker({ files, onChange, max = 5 }: {
  files: File[];
  onChange: (files: File[]) => void;
  max?: number;
}) {
  const { t } = useTranslation("common");
  const { user } = useAuth();
  const [over, setOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [urls, setUrls] = useState<string[]>([]);

  useEffect(() => {
    const created = files.map((file) => URL.createObjectURL(file));
    setUrls(created);
    return () => created.forEach((url) => URL.revokeObjectURL(url));
  }, [files]);

  if (user?.demo || NO_UPLOADS) return <p className={styles.hint}>{t(user?.demo ? "demo.no_upload" : "files.unavailable")}</p>;

  const add = (list: FileList | null) => {
    const added = Array.from(list ?? []);
    const good = added.filter((f) => f.type.startsWith("image/") && f.size <= MAX_IMAGE_BYTES);
    const next = [...(max === 1 ? [] : files), ...good];
    setError(good.length < added.length ? t("files.refused") : next.length > max ? t("files.too_many", { count: max }) : null);
    if (good.length) onChange(next.slice(0, max));
  };

  return (
    <div className={styles.field}>
      <label
        className={cx(styles.files, over && styles.filesOver)}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}
      >
        <ImagePlus size={24} aria-hidden />
        <span>{t(max === 1 ? "files.drop_one" : "files.drop")}</span>
        <input
          type="file"
          accept="image/*"
          multiple={max > 1}
          className="sr-only"
          onChange={(e) => { add(e.target.files); e.target.value = ""; }}
        />
      </label>
      {error && <p className={styles.fieldError} role="alert">{error}</p>}
      {urls.length > 0 && (
        <div className={styles.thumbs}>
          {urls.map((url, i) => (
            <div key={url} className={styles.thumb}>
              <img src={url} alt={files[i]?.name ?? ""} />
              <button type="button" aria-label={t("files.remove")} onClick={() => onChange(files.filter((_, j) => j !== i))}>
                <X size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const ToastContext = createContext<(message: string, tone?: Tone) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; message: string; tone: Tone }[]>([]);
  const nextId = useRef(0);
  const { t } = useTranslation("common");

  const show = useCallback((message: string, tone: Tone = "ok") => {
    const id = nextId.current++;
    setToasts((list) => [...list, { id, message, tone }]);
    setTimeout(() => setToasts((list) => list.filter((x) => x.id !== id)), 4500);
  }, []);

  useEffect(() => {
    const refused = () => show(t("demo.refused"), "info");
    window.addEventListener("demo-refused", refused);
    return () => window.removeEventListener("demo-refused", refused);
  }, [show, t]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className={styles.toasts}>
        {toasts.map((x) => <Alert key={x.id} tone={x.tone} className={styles.toast}>{x.message}</Alert>)}
      </div>
    </ToastContext.Provider>
  );
}
