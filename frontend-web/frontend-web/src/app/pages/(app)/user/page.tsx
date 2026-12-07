"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pencil, Trash2, UserPlus } from "lucide-react";
import PasswordInput from "@/app/components/PasswordInput";
import { RoleName } from "@/app/components/status";
import {
  Alert, Avatar, Badge, Button, Chips, ConfirmModal, EmptyState, Field, IconButton, Modal, PageHeader, SearchInput,
  Skeleton, ui, useToast,
} from "@/app/components/ui";
import { useAuth, User } from "@/app/context/AuthContext";
import userService, { Employee } from "@/app/services/userService";
import accountErrors from "@/app/utils/accountError";
import personName from "@/app/utils/personName";

const ROLES = ["Operateur", "Technicien", "Magasinier", "Responsable", "Admin"];

function UserForm({ user, onSaved, onClose }: { user: User | null; onSaved: () => void; onClose: () => void }) {
  const { t } = useTranslation("common");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (!data.get("password")) data.delete("password");
    setBusy(true);
    try {
      await (user ? userService.update(user.id, data) : userService.create(data));
      onSaved();
      onClose();
    } catch (err: any) {
      setErrors(accountErrors(err.response?.data, t));
      setBusy(false);
    }
  };

  return (
    <Modal title={t(user ? "us.edit_account" : "us.Add_User")} onClose={onClose}>
      <form className={ui.form} onSubmit={submit}>
        {errors.form && <Alert tone="danger">{errors.form}</Alert>}
        <div className={ui.row}>
          <Field label={t("signup.first_name")} error={errors.first_name}><input name="first_name" required defaultValue={user?.first_name} /></Field>
          <Field label={t("signup.last_name")} error={errors.last_name}><input name="last_name" required defaultValue={user?.last_name} /></Field>
          <Field label={t("signup.numidentif")} error={errors.numidentif}>
            <input name="numidentif" required inputMode="numeric" pattern="[0-9]+" defaultValue={user?.numidentif} />
          </Field>
          <Field label={t("signup.numtel")} error={errors.numtel}><input name="numtel" type="tel" defaultValue={user?.numtel ?? ""} /></Field>
          <Field label={t("signup.email")} error={errors.email}><input name="email" type="email" required defaultValue={user?.email} /></Field>
          <Field label={t("signup.role")} error={errors.role}>
            <select name="role" defaultValue={user?.role ?? "Operateur"}>
              {ROLES.map((r) => <option key={r} value={r}>{t(`role_selection.role_${r.toLowerCase()}`)}</option>)}
            </select>
          </Field>
        </div>
        <Field label={t("signup.password")} error={errors.password} hint={t(user ? "us.password_unchanged" : "signup.password_rules")}>
          <PasswordInput name="password" autoComplete="new-password" required={!user} />
        </Field>
        <div className={ui.formActions}>
          <Button variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" busy={busy}>{t("common.save")}</Button>
        </div>
      </form>
    </Modal>
  );
}

function EmployeeForm({ employee, onSaved, onClose }: { employee: Employee | null; onSaved: () => void; onClose: () => void }) {
  const { t } = useTranslation("common");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    try {
      await (employee ? userService.updateEmployee(employee.id, data) : userService.createEmployee(data));
      onSaved();
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <Modal title={t(employee ? "us.edit_employee" : "us.Add_user_company")} onClose={onClose}>
      <form className={ui.form} onSubmit={submit}>
        {failed && <Alert tone="danger">{t("us.employee_error")}</Alert>}
        <div className={ui.row}>
          <Field label={t("signup.first_name")}><input name="prenomuc" required defaultValue={employee?.prenomuc} /></Field>
          <Field label={t("signup.last_name")}><input name="nomuc" required defaultValue={employee?.nomuc} /></Field>
        </div>
        <Field label={t("signup.numidentif")}>
          <input name="numidentifuc" required inputMode="numeric" pattern="[0-9]+" defaultValue={employee?.numidentifuc} />
        </Field>
        <div className={ui.formActions}>
          <Button variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" busy={busy}>{t("common.save")}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function UsersPage() {
  const { t } = useTranslation("common");
  const { user: me } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState<User[] | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<"accounts" | "employees">("accounts");
  const [query, setQuery] = useState("");
  const [editingUser, setEditingUser] = useState<User | "new" | null>(null);
  const [editingEmployee, setEditingEmployee] = useState<Employee | "new" | null>(null);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [deletingEmployee, setDeletingEmployee] = useState<Employee | null>(null);

  const load = useCallback(() => {
    Promise.all([userService.list(), userService.employees()]).then(([list, people]) => {
      setUsers(list);
      setEmployees(people);
      setFailed(false);
    }, () => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const needle = query.trim().toLowerCase();
  const matches = (...texts: unknown[]) => !needle || texts.join(" ").toLowerCase().includes(needle);
  const shownUsers = users?.filter((u) => matches(u.first_name, u.last_name, u.email, u.numidentif)) ?? [];
  const shownEmployees = employees.filter((x) => matches(x.nomuc, x.prenomuc, x.numidentifuc));
  const withAccount = new Set(users?.map((u) => String(u.numidentif)));
  const saved = () => { load(); toast(t("common.saved")); };

  return (
    <>
      <PageHeader title={t("header.users")} subtitle={t(tab === "accounts" ? "us.accounts_text" : "us.employees_text")}>
        <Button onClick={() => (tab === "accounts" ? setEditingUser("new") : setEditingEmployee("new"))}>
          <UserPlus size={18} aria-hidden /> {t(tab === "accounts" ? "us.Add_User" : "us.Add_user_company")}
        </Button>
      </PageHeader>
      <div className={ui.toolbar}>
        <Chips
          label={t("header.users")}
          options={[
            { value: "accounts", label: `${t("us.accounts")} (${users?.length ?? 0})` },
            { value: "employees", label: `${t("us.employees")} (${employees.length})` },
          ]}
          value={tab}
          onChange={setTab}
        />
        <SearchInput value={query} onChange={setQuery} placeholder={t("us.search")} />
      </div>
      {failed && <Alert tone="danger">{t("us.load_error")}</Alert>}
      {!users && !failed && <Skeleton height={320} />}

      {users && tab === "accounts" && (
        shownUsers.length === 0 ? <EmptyState title={t("us.no_result")} /> : (
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead>
                <tr>
                  <th>{t("us.person")}</th>
                  <th>{t("signup.role")}</th>
                  <th>{t("signup.numidentif")}</th>
                  <th>{t("signup.numtel")}</th>
                  <th><span className="sr-only">{t("stock.actions")}</span></th>
                </tr>
              </thead>
              <tbody>
                {shownUsers.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div className={ui.person}>
                        <Avatar person={u} />
                        <div><strong>{personName(u)}</strong><span className={ui.sub}>{u.email}</span></div>
                      </div>
                    </td>
                    <td data-label={t("signup.role")}><span><Badge tone={u.role === "Admin" || u.role === "Responsable" ? "info" : "neutral"}><RoleName role={u.role} /></Badge></span></td>
                    <td data-label={t("signup.numidentif")} className={ui.num}>{u.numidentif}</td>
                    <td data-label={t("signup.numtel")} className={ui.num}>{u.numtel || "—"}</td>
                    <td>
                      <div className={ui.cellActions}>
                        <IconButton label={t("us.edit_account")} onClick={() => setEditingUser(u)}><Pencil size={17} /></IconButton>
                        {u.id !== me?.id && <IconButton label={t("us.delete_account")} danger onClick={() => setDeletingUser(u)}><Trash2 size={17} /></IconButton>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {users && tab === "employees" && (
        shownEmployees.length === 0 ? <EmptyState title={t("us.no_result")} /> : (
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead>
                <tr>
                  <th>{t("us.person")}</th>
                  <th>{t("signup.numidentif")}</th>
                  <th>{t("us.account")}</th>
                  <th><span className="sr-only">{t("stock.actions")}</span></th>
                </tr>
              </thead>
              <tbody>
                {shownEmployees.map((x) => (
                  <tr key={x.id}>
                    <td><strong>{x.prenomuc} {x.nomuc}</strong></td>
                    <td data-label={t("signup.numidentif")} className={ui.num}>{x.numidentifuc}</td>
                    <td data-label={t("us.account")}>
                      <span>{withAccount.has(String(x.numidentifuc))
                        ? <Badge tone="ok">{t("us.account_yes")}</Badge>
                        : <Badge tone="neutral">{t("us.account_no")}</Badge>}</span>
                    </td>
                    <td>
                      <div className={ui.cellActions}>
                        <IconButton label={t("us.edit_employee")} onClick={() => setEditingEmployee(x)}><Pencil size={17} /></IconButton>
                        <IconButton label={t("us.delete_employee")} danger onClick={() => setDeletingEmployee(x)}><Trash2 size={17} /></IconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {editingUser && <UserForm user={editingUser === "new" ? null : editingUser} onSaved={saved} onClose={() => setEditingUser(null)} />}
      {editingEmployee && (
        <EmployeeForm employee={editingEmployee === "new" ? null : editingEmployee} onSaved={saved} onClose={() => setEditingEmployee(null)} />
      )}
      {deletingUser && (
        <ConfirmModal
          title={t("us.delete_account")}
          message={t("us.delete_account_warning", { name: personName(deletingUser) })}
          confirmLabel={t("machine.delete")}
          onConfirm={async () => { await userService.remove(deletingUser.id); load(); toast(t("common.deleted")); }}
          onClose={() => setDeletingUser(null)}
        />
      )}
      {deletingEmployee && (
        <ConfirmModal
          title={t("us.delete_employee")}
          message={t("us.delete_employee_warning", { name: `${deletingEmployee.prenomuc} ${deletingEmployee.nomuc}` })}
          confirmLabel={t("machine.delete")}
          onConfirm={async () => { await userService.removeEmployee(deletingEmployee.id); load(); toast(t("common.deleted")); }}
          onClose={() => setDeletingEmployee(null)}
        />
      )}
    </>
  );
}
