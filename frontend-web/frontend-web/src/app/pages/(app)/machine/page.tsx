"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useTranslation } from "react-i18next";
import { CirclePlus, Cog, Pencil, Trash2, TriangleAlert } from "lucide-react";
import ProblemModal from "@/app/components/ProblemModal";
import { MACHINE_STATUS, MachineIcon, MachineStatus, ProblemStatus } from "@/app/components/status";
import {
  Alert, Button, Chips, ConfirmModal, EmptyState, Field, IconButton, ImagePicker, Modal, PageHeader, SearchInput,
  Skeleton, buttonClass, ui, useToast,
} from "@/app/components/ui";
import { useAuth } from "@/app/context/AuthContext";
import machineService, { Machine } from "@/app/services/machineService";
import problemeService, { Probleme } from "@/app/services/problemeService";
import details from "@/app/styles/details.module.css";
import styles from "@/app/styles/machine.module.css";

const MANAGERS = ["Admin", "Responsable"]; // same policy as the API

function Picture({ machine }: { machine: Machine }) {
  const [broken, setBroken] = useState(false);
  return (
    <div className={styles.picture}>
      {machine.image && !broken
        ? <img src={machine.image} alt="" onError={() => setBroken(true)} />
        : <MachineIcon type={machine.type} size={46} />}
    </div>
  );
}

function MachineForm({ machine, types, onSaved, onClose }: {
  machine: Machine | null;
  types: string[];
  onSaved: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("common");
  const [photo, setPhoto] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (!data.get("dateDerniereMaintenance")) data.delete("dateDerniereMaintenance");
    if (photo[0]) data.append("image", photo[0]);
    setBusy(true);
    try {
      await (machine ? machineService.update(machine.id, data) : machineService.create(data));
      onSaved();
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <Modal title={t(machine ? "machine.updateMachine" : "machine.addMachine")} onClose={onClose}>
      <form className={ui.form} onSubmit={submit}>
        {failed && <Alert tone="danger">{t("machine.formSubmitError")}</Alert>}
        <Field label={t("machine.machineName")}><input name="nom" required maxLength={255} defaultValue={machine?.nom} /></Field>
        <div className={ui.row}>
          <Field label={t("machine.type")}><input name="type" required maxLength={100} list="machine-types" defaultValue={machine?.type} /></Field>
          <Field label={t("machine.status")}>
            <select name="statut" defaultValue={machine?.statut ?? "Fonctionnel"}>
              {Object.entries(MACHINE_STATUS).map(([value, { key }]) => <option key={value} value={value}>{t(key)}</option>)}
            </select>
          </Field>
        </div>
        <datalist id="machine-types">{types.map((x) => <option key={x} value={x} />)}</datalist>
        <Field label={t("machine.lastMaintenance")}>
          <input type="date" name="dateDerniereMaintenance" defaultValue={machine?.dateDerniereMaintenance?.slice(0, 10)} />
        </Field>
        <ImagePicker files={photo} onChange={setPhoto} max={1} />
        <div className={ui.formActions}>
          <Button variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" busy={busy}>{t("common.save")}</Button>
        </div>
      </form>
    </Modal>
  );
}

function MachineDetails({ machine, problems, onOpenProblem, onClose }: {
  machine: Machine;
  problems: Probleme[];
  onOpenProblem: (id: number) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation("common");
  return (
    <Modal title={machine.nom} onClose={onClose} wide>
      <dl className={details.facts}>
        <div><dt>{t("machine.type")}</dt><dd>{machine.type}</dd></div>
        <div><dt>{t("machine.status")}</dt><dd><MachineStatus value={machine.statut} /></dd></div>
        <div><dt>{t("machine.lastMaintenance")}</dt><dd>{new Date(machine.dateDerniereMaintenance).toLocaleDateString(i18n.language, { dateStyle: "long" })}</dd></div>
        <div><dt>{t("machine.failureCount")}</dt><dd>{problems.length}</dd></div>
      </dl>
      <section className={details.section}>
        <h3>{t("machine.history")}</h3>
        {problems.length === 0 && <p className={ui.muted}>{t("machine.noHistory")}</p>}
        <ul className={styles.history}>
          {problems.slice(0, 8).map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => onOpenProblem(p.id)}>
                <span dir="auto">
                  {p.description}
                  <span className={ui.sub}>#{p.id} · {new Date(p.dateSignalement).toLocaleDateString(i18n.language, { dateStyle: "medium" })}</span>
                </span>
                <ProblemStatus value={p.status} />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div className={ui.formActions}>
        <Link href={`/pages/probleme?machine=${machine.id}`} className={buttonClass()}>
          <TriangleAlert size={18} aria-hidden /> {t("header.report_problem")}
        </Link>
      </div>
    </Modal>
  );
}

export default function MachinesPage() {
  const { t, i18n } = useTranslation("common");
  const { user } = useAuth();
  const toast = useToast();
  const canManage = MANAGERS.includes(user?.role ?? "");

  const [machines, setMachines] = useState<Machine[] | null>(null);
  const [problems, setProblems] = useState<Probleme[]>([]);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [editing, setEditing] = useState<Machine | "new" | null>(null);
  const [deleting, setDeleting] = useState<Machine | null>(null);
  const [opened, setOpened] = useState<Machine | null>(null);
  const [problemId, setProblemId] = useState<number | null>(null);

  const load = useCallback(() => {
    machineService.list().then((list) => { setMachines(list); setFailed(false); }, () => setFailed(true));
    problemeService.list().then(setProblems, () => {});
  }, []);
  useEffect(load, [load]);

  const types = useMemo(() => [...new Set(machines?.map((m) => m.type))].sort(), [machines]);
  const needle = query.trim().toLowerCase();
  const visible = machines?.filter((m) =>
    (!status || m.statut === status) && (!type || m.type === type) &&
    (!needle || `${m.nom} ${m.type}`.toLowerCase().includes(needle)));

  return (
    <>
      <PageHeader title={t("header.machine")} subtitle={machines ? t("machine.count", { count: machines.length }) : undefined}>
        {canManage && <Button onClick={() => setEditing("new")}><CirclePlus size={18} aria-hidden /> {t("machine.addMachine")}</Button>}
      </PageHeader>

      <div className={ui.toolbar}>
        <SearchInput value={query} onChange={setQuery} placeholder={t("machine.search")} />
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label={t("machine.filter_type")}>
          <option value="">{t("machine.all_types")}</option>
          {types.map((x) => <option key={x}>{x}</option>)}
        </select>
        <Chips
          label={t("machine.filter_status")}
          options={[{ value: "", label: t("common.all") }, ...Object.entries(MACHINE_STATUS).map(([value, { key }]) => ({ value, label: t(key) }))]}
          value={status}
          onChange={setStatus}
        />
      </div>

      {failed && <Alert tone="danger">{t("machine.loadError")}</Alert>}
      {!visible && !failed && <div className={styles.grid}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} height={230} />)}</div>}
      {visible?.length === 0 && (
        <EmptyState icon={<Cog size={40} strokeWidth={1.5} />} title={t("machine.no_machines")}>
          {canManage && machines?.length === 0 && <Button onClick={() => setEditing("new")}>{t("machine.addMachine")}</Button>}
        </EmptyState>
      )}
      <div className={styles.grid}>
        {visible?.map((m) => (
          <article key={m.id} className={styles.card}>
            <button type="button" className={styles.open} onClick={() => setOpened(m)}>
              <Picture machine={m} />
              <span className={styles.body}>
                <MachineStatus value={m.statut} />
                <strong>{m.nom}</strong>
                <span className={ui.sub}>{m.type}</span>
                <span className={ui.sub}>{t("machine.lastMaintenance")} : {new Date(m.dateDerniereMaintenance).toLocaleDateString(i18n.language)}</span>
              </span>
            </button>
            {canManage && (
              <div className={styles.tools}>
                <IconButton label={t("machine.updateMachine")} onClick={() => setEditing(m)}><Pencil size={17} /></IconButton>
                <IconButton label={t("machine.deleteMachine")} danger onClick={() => setDeleting(m)}><Trash2 size={17} /></IconButton>
              </div>
            )}
          </article>
        ))}
      </div>

      {editing && (
        <MachineForm
          machine={editing === "new" ? null : editing}
          types={types}
          onSaved={() => { load(); toast(t(editing === "new" ? "machine.addedSuccessfully" : "machine.updatedSuccessfully")); }}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <ConfirmModal
          title={t("machine.deleteMachine")}
          message={t("machine.deleteWarning", { name: deleting.nom })}
          confirmLabel={t("machine.delete")}
          onConfirm={async () => { await machineService.remove(deleting.id); load(); toast(t("machine.deletedSuccessfully")); }}
          onClose={() => setDeleting(null)}
        />
      )}
      {opened && (
        <MachineDetails
          machine={opened}
          problems={problems.filter((p) => p.machine.id === opened.id)}
          onOpenProblem={setProblemId}
          onClose={() => setOpened(null)}
        />
      )}
      {problemId !== null && <ProblemModal id={problemId} onClose={() => setProblemId(null)} />}
    </>
  );
}
