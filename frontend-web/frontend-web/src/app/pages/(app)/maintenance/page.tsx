"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { CalendarPlus, ChevronLeft, ChevronRight, CirclePlus, Pencil, Sparkles, Trash2, TriangleAlert } from "lucide-react";
import { splitSteps } from "@/app/components/AIAnalysis";
import { TaskStatus } from "@/app/components/status";
import {
  Alert, Badge, Button, Chips, ConfirmModal, EmptyState, Field, IconButton, Modal, PageHeader, Skeleton, cx, ui, useToast,
} from "@/app/components/ui";
import { useAuth } from "@/app/context/AuthContext";
import problemeService, { Probleme } from "@/app/services/problemeService";
import taskService, { DONE, Task, Technicien } from "@/app/services/taskService";
import styles from "@/app/styles/maintenance.module.css";
import personName from "@/app/utils/personName";

const TEAM = ["Admin", "Responsable", "Technicien"]; // same policy as the API
const MAX_IN_CELL = 2;

// Local calendar day as YYYY-MM-DD.
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const fromKey = (key: string) => new Date(`${key}T09:00:00`);

// Six weeks at most, starting on a Monday.
function monthGrid(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  return Array.from({ length: Math.ceil((offset + length) / 7) * 7 }, (_, i) =>
    new Date(month.getFullYear(), month.getMonth(), 1 - offset + i));
}

type Draft = Pick<Task, "description" | "priority" | "technicien" | "isAI"> & { day: string };

function TaskForm({ initial, title, techniciens, onSave, onClose }: {
  initial: Draft;
  title: string;
  techniciens: Technicien[];
  onSave: (draft: Draft) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation("common");
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onSave(draft);
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <Modal title={title} onClose={onClose}>
      <form className={ui.form} onSubmit={submit}>
        {failed && <Alert tone="danger">{t("common.action_failed")}</Alert>}
        <Field label={t("tasks.description")}>
          <textarea required rows={3} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
        </Field>
        <div className={ui.row}>
          <Field label={t("tasks.date")}>
            <input type="date" required value={draft.day} onChange={(e) => setDraft({ ...draft, day: e.target.value })} />
          </Field>
          <Field label={t("problem_list.technician")}>
            <select value={draft.technicien ?? ""} onChange={(e) => setDraft({ ...draft, technicien: e.target.value ? Number(e.target.value) : null })}>
              <option value="">{t("problem_list.unassigned")}</option>
              {techniciens.map((p) => <option key={p.id} value={p.id}>{personName(p)}</option>)}
            </select>
          </Field>
        </div>
        <div className={ui.field}>
          <strong>{t("tasks.priority")}</strong>
          <Chips
            label={t("tasks.priority")}
            options={[{ value: "normal", label: t("tasks.normal") }, { value: "urgent", label: t("tasks.urgent") }]}
            value={draft.priority}
            onChange={(priority: Task["priority"]) => setDraft({ ...draft, priority })}
          />
        </div>
        <div className={ui.formActions}>
          <Button variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" busy={busy}>{t("common.save")}</Button>
        </div>
      </form>
    </Modal>
  );
}

// Open problems whose analysis recommends something: each one can become a task.
function Suggestions({ problems, onPick, onClose }: { problems: Probleme[]; onPick: (p: Probleme) => void; onClose: () => void }) {
  const { t } = useTranslation("common");
  return (
    <Modal title={t("tasks.suggestions")} onClose={onClose} wide>
      <p className={ui.muted}>{t("tasks.suggestions_text")}</p>
      {problems.length === 0 && <EmptyState icon={<Sparkles size={36} strokeWidth={1.5} />} title={t("tasks.no_suggestions")} />}
      <ul className={styles.suggestions}>
        {problems.map((p) => (
          <li key={p.id}>
            <div>
              <strong>{p.machine.nom} <span className={ui.muted}>#{p.id}</span></strong>
              <p dir="auto">{splitSteps(p.ai_recommendations ?? "")}</p>
            </div>
            <Button variant="secondary" small onClick={() => onPick(p)}><CalendarPlus size={16} aria-hidden /> {t("tasks.plan")}</Button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

export default function MaintenancePage() {
  const { t, i18n } = useTranslation("common");
  const { user } = useAuth();
  const toast = useToast();
  const canEdit = TEAM.includes(user?.role ?? "");
  const today = dayKey(new Date());

  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [techniciens, setTechniciens] = useState<Technicien[]>([]);
  const [problems, setProblems] = useState<Probleme[]>([]);
  const [failed, setFailed] = useState(false);
  const [month, setMonth] = useState(() => new Date());
  const [day, setDay] = useState(today);
  const [form, setForm] = useState<{ task: Task | null; draft: Draft } | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [suggesting, setSuggesting] = useState(false);

  const load = useCallback(() => {
    taskService.list().then((list) => { setTasks(list); setFailed(false); }, () => setFailed(true));
  }, []);
  useEffect(() => {
    load();
    taskService.techniciens().then(setTechniciens, () => {});
    problemeService.list().then(setProblems, () => {});
  }, [load]);

  const byDay = useMemo(() => {
    const map: Record<string, Task[]> = {};
    for (const task of tasks ?? []) (map[dayKey(new Date(task.date_debut))] ??= []).push(task);
    for (const list of Object.values(map)) list.sort((a, b) => Number(b.priority === "urgent") - Number(a.priority === "urgent"));
    return map;
  }, [tasks]);

  const days = monthGrid(month);
  const weekday = new Intl.DateTimeFormat(i18n.language, { weekday: "short" });
  const late = (task: Task) => task.statut !== DONE && dayKey(new Date(task.date_debut)) < today;
  const technicien = (id: number | null) => {
    const person = techniciens.find((x) => x.id === id);
    return person ? personName(person) : t("problem_list.unassigned");
  };
  const suggestions = problems.filter((p) => (p.status === "ouvert" || p.status === "en_cours") && p.ai_recommendations);
  const upcoming = (tasks ?? [])
    .filter((x) => x.statut !== DONE)
    .sort((a, b) => a.date_debut.localeCompare(b.date_debut))
    .slice(0, 6);

  const emptyDraft: Draft = { description: "", priority: "normal", technicien: null, isAI: false, day };

  const save = async (draft: Draft) => {
    const { day: date, ...fields } = draft;
    const data = { ...fields, date_debut: fromKey(date).toISOString() };
    if (form?.task) await taskService.update(form.task.id, data);
    else await taskService.create(data);
    load();
    setDay(date);
    setMonth(fromKey(date));
    toast(t("tasks.saved"));
  };

  const toggle = async (task: Task) => {
    try {
      if (task.statut === DONE) await taskService.update(task.id, { statut: "En attente", date_fin: null });
      else await taskService.complete(task.id);
      load();
    } catch {
      toast(t("common.action_failed"), "danger");
    }
  };

  const row = (task: Task, showDate: boolean) => (
    <li key={task.id} className={cx(styles.task, task.statut === DONE && styles.done)}>
      <input
        type="checkbox"
        checked={task.statut === DONE}
        disabled={!canEdit}
        onChange={() => toggle(task)}
        aria-label={t("tasks.mark_done", { task: task.description })}
      />
      <div className={styles.taskBody}>
        <span className={styles.taskText} dir="auto">{task.description}</span>
        <span className={ui.sub}>
          {showDate && `${new Date(task.date_debut).toLocaleDateString(i18n.language, { weekday: "short", day: "numeric", month: "short" })} · `}
          {technicien(task.technicien)}
        </span>
        <span className={styles.tags}>
          {task.priority === "urgent" && task.statut !== DONE && <Badge tone="danger">{t("tasks.urgent")}</Badge>}
          {late(task) && <Badge tone="warn">{t("tasks.late")}</Badge>}
          {task.statut === "En cours" && <TaskStatus value={task.statut} />}
          {task.isAI && <Badge tone="info">{t("tasks.from_ai")}</Badge>}
        </span>
      </div>
      {canEdit && (
        <div className={ui.cellActions}>
          <IconButton
            label={t("profile.edit")}
            onClick={() => setForm({ task, draft: { ...task, day: dayKey(new Date(task.date_debut)) } })}
          ><Pencil size={16} /></IconButton>
          <IconButton label={t("machine.delete")} danger onClick={() => setDeleting(task)}><Trash2 size={16} /></IconButton>
        </div>
      )}
    </li>
  );

  return (
    <>
      <PageHeader title={t("tasks.title")} subtitle={t("tasks.subtitle")}>
        {canEdit && (
          <>
            <Button variant="secondary" onClick={() => setSuggesting(true)}>
              <Sparkles size={18} aria-hidden /> {t("tasks.suggestions")} ({suggestions.length})
            </Button>
            <Button onClick={() => setForm({ task: null, draft: emptyDraft })}><CirclePlus size={18} aria-hidden /> {t("tasks.new")}</Button>
          </>
        )}
      </PageHeader>
      {failed && <Alert tone="danger">{t("tasks.load_error")}</Alert>}
      {!tasks && !failed && <Skeleton height={420} />}

      {tasks && (
        <div className={styles.layout}>
          <section className={ui.card}>
            <div className={styles.monthBar}>
              <h2>{month.toLocaleDateString(i18n.language, { month: "long", year: "numeric" })}</h2>
              <div className={ui.actions}>
                <Button variant="secondary" small onClick={() => { setMonth(new Date()); setDay(today); }}>{t("tasks.today")}</Button>
                <IconButton className={styles.arrow} label={t("tasks.previous_month")} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={20} /></IconButton>
                <IconButton className={styles.arrow} label={t("tasks.next_month")} onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={20} /></IconButton>
              </div>
            </div>
            <div className={styles.calendar}>
              {days.slice(0, 7).map((d) => <span key={d.getDay()} className={styles.weekday}>{weekday.format(d)}</span>)}
              {days.map((d) => {
                const key = dayKey(d);
                const list = byDay[key] ?? [];
                return (
                  <button
                    key={key}
                    type="button"
                    className={cx(styles.day, d.getMonth() !== month.getMonth() && styles.outside, key === today && styles.today)}
                    aria-pressed={key === day}
                    aria-label={`${d.toLocaleDateString(i18n.language, { day: "numeric", month: "long" })}, ${t("tasks.count", { count: list.length })}`}
                    onClick={() => setDay(key)}
                  >
                    <span className={styles.date}>{d.getDate()}</span>
                    {list.slice(0, MAX_IN_CELL).map((task) => (
                      <span
                        key={task.id}
                        dir="auto"
                        className={cx(styles.pill, task.statut === DONE ? styles.pillDone : task.priority === "urgent" || late(task) ? styles.pillUrgent : null)}
                      >{task.description}</span>
                    ))}
                    {list.length > MAX_IN_CELL && <span className={styles.moreTasks}>+{list.length - MAX_IN_CELL}</span>}
                  </button>
                );
              })}
            </div>
          </section>

          <div className={styles.column}>
            <section className={ui.card}>
              <h2 className={ui.cardTitle}>
                {fromKey(day).toLocaleDateString(i18n.language, { weekday: "long", day: "numeric", month: "long" })}
                {canEdit && (
                  <IconButton label={t("tasks.new")} onClick={() => setForm({ task: null, draft: emptyDraft })}><CirclePlus size={19} /></IconButton>
                )}
              </h2>
              {byDay[day]?.length ? <ul className={styles.tasks}>{byDay[day].map((x) => row(x, false))}</ul> : <p className={ui.muted}>{t("tasks.none")}</p>}
            </section>
            <section className={ui.card}>
              <h2 className={ui.cardTitle}><span className={styles.withIcon}><TriangleAlert size={18} aria-hidden /> {t("tasks.upcoming")}</span></h2>
              {upcoming.length ? <ul className={styles.tasks}>{upcoming.map((x) => row(x, true))}</ul> : <p className={ui.muted}>{t("tasks.nothing_left")}</p>}
            </section>
          </div>
        </div>
      )}

      {suggesting && (
        <Suggestions
          problems={suggestions}
          onClose={() => setSuggesting(false)}
          onPick={(p) => {
            setSuggesting(false);
            setForm({
              task: null,
              draft: {
                description: `${p.machine.nom} (#${p.id}) :
${splitSteps(p.ai_recommendations ?? "")}`,
                priority: p.ai_severity === "high" ? "urgent" : "normal",
                technicien: p.technicien?.id ?? null, isAI: true, day,
              },
            });
          }}
        />
      )}
      {form && (
        <TaskForm
          title={t(form.task ? "tasks.edit" : "tasks.new")}
          initial={form.draft}
          techniciens={techniciens}
          onSave={save}
          onClose={() => setForm(null)}
        />
      )}
      {deleting && (
        <ConfirmModal
          title={t("tasks.delete")}
          message={deleting.description}
          confirmLabel={t("machine.delete")}
          onConfirm={async () => { await taskService.remove(deleting.id); load(); }}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
