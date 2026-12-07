import { useState } from "react";
import { Alert, View } from "react-native";
import { Trash2, UserPlus } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import accountErrors from "../accountErrors";
import api from "../client";
import { useLoad } from "../hooks";
import { useUser } from "../session";
import { ROLE } from "../status";
import { useTheme } from "../theme";
import { personName } from "../types";
import { Badge, Button, Card, Chips, Field, IconButton, ListState, Notice, Row, Screen, SearchField, Sheet, T } from "../ui";

interface Account {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  numidentif: number;
  numtel: string | null;
}

// A person allowed to create an account.
interface Employee {
  id: number;
  prenomuc: string;
  nomuc: string;
  numidentifuc: number;
}

const ROLES = ["Operateur", "Technicien", "Magasinier", "Responsable", "Admin"];

// Asks before something that cannot be undone.
function confirm(title: string, message: string, action: string, cancel: string, onConfirm: () => void) {
  Alert.alert(title, message, [
    { text: cancel, style: "cancel" },
    { text: action, style: "destructive", onPress: onConfirm },
  ]);
}

function AccountSheet({ account, self, onDone, onClose }: {
  account: Account | null;
  self: boolean;
  onDone: (message: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [values, setValues] = useState({
    first_name: account?.first_name ?? "",
    last_name: account?.last_name ?? "",
    numidentif: account ? String(account.numidentif) : "",
    numtel: account?.numtel ?? "",
    email: account?.email ?? "",
    password: "",
  });
  const [role, setRole] = useState(account?.role ?? "Operateur");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const field = (name: keyof typeof values) => ({
    value: values[name],
    error: errors[name],
    onChangeText: (value: string) => {
      setValues({ ...values, [name]: value });
      setErrors(({ [name]: _fixed, form: _form, ...others }) => others);
    },
  });

  const save = async () => {
    const missing = (["first_name", "last_name", "numidentif", "email"] as const).filter((name) => !values[name].trim());
    if (!account && !values.password) missing.push("password" as never);
    if (missing.length) return setErrors(Object.fromEntries(missing.map((name) => [name, t("mobile.required")])));
    const { password, ...rest } = values;
    const data = new FormData(); // the only format this endpoint reads, as it takes photos too
    Object.entries(rest).forEach(([key, value]) => data.append(key, value.trim()));
    data.append("role", role);
    if (password) data.append("password", password);
    setBusy(true);
    try {
      await (account ? api.patch(`/users/${account.id}/`, data) : api.post("/users/", data));
      onDone(t("common.saved"));
    } catch (error) {
      setErrors(accountErrors(error, t));
      setBusy(false);
    }
  };

  const remove = () => account && confirm(
    t("us.delete_account"), t("us.delete_account_warning", { name: personName(account) }), t("machine.delete"), t("common.cancel"),
    async () => {
      try {
        await api.delete(`/users/${account.id}/`);
        onDone(t("common.deleted"));
      } catch (error) {
        setErrors(accountErrors(error, t));
      }
    },
  );

  return (
    <Sheet title={t(account ? "us.edit_account" : "us.Add_User")} onClose={onClose}>
      {errors.form && <Notice tone="danger">{errors.form}</Notice>}
      <Field label={t("signup.first_name")} autoComplete="off" {...field("first_name")} />
      <Field label={t("signup.last_name")} autoComplete="off" {...field("last_name")} />
      <Field label={t("signup.numidentif")} keyboardType="number-pad" {...field("numidentif")} />
      <Field label={t("signup.numtel")} keyboardType="phone-pad" {...field("numtel")} />
      <Field label={t("signup.email")} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} {...field("email")} />
      <T variant="strong">{t("signup.role")}</T>
      {/* nobody takes away their own Admin role by mistake */}
      {self ? <Badge tone="info" label={t(ROLE[role] ?? role)} /> : (
        <Chips options={ROLES.map((value) => ({ value, label: t(ROLE[value]) }))} value={role} onChange={(value) => { setRole(value); setErrors({}); }} />
      )}
      {errors.role && <T variant="small" color={colors.danger}>{errors.role}</T>}
      <Field
        label={t("signup.password")}
        secureTextEntry
        autoCapitalize="none"
        hint={t(account ? "us.password_unchanged" : "signup.password_rules")}
        {...field("password")}
      />
      <Button busy={busy} label={t("common.save")} onPress={save} />
      {account && !self && <Button variant="danger" icon={Trash2} label={t("us.delete_account")} onPress={remove} />}
    </Sheet>
  );
}

function EmployeeSheet({ employee, onDone, onClose }: { employee: Employee | null; onDone: (message: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const [first, setFirst] = useState(employee?.prenomuc ?? "");
  const [last, setLast] = useState(employee?.nomuc ?? "");
  const [number, setNumber] = useState(employee ? String(employee.numidentifuc) : "");
  const [failed, setFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!first.trim() || !last.trim() || !/^\d+$/.test(number.trim())) return setFailed(t("mobile.required"));
    const data = { prenomuc: first.trim(), nomuc: last.trim(), numidentifuc: number.trim() };
    setBusy(true);
    try {
      await (employee ? api.patch(`/company/${employee.id}/`, data) : api.post("/company/", data));
      onDone(t("common.saved"));
    } catch (error) {
      const form = accountErrors(error, t).form;
      setFailed(form === t("signup.error.failed") ? t("us.employee_error") : form);
      setBusy(false);
    }
  };

  const remove = () => employee && confirm(
    t("us.delete_employee"), t("us.delete_employee_warning", { name: `${employee.prenomuc} ${employee.nomuc}` }), t("machine.delete"), t("common.cancel"),
    async () => {
      try {
        await api.delete(`/company/${employee.id}/`);
        onDone(t("common.deleted"));
      } catch (error) {
        setFailed(accountErrors(error, t).form ?? t("common.action_failed"));
      }
    },
  );

  return (
    <Sheet title={t(employee ? "us.edit_employee" : "us.Add_user_company")} onClose={onClose}>
      {failed && <Notice tone="danger">{failed}</Notice>}
      <Field label={t("signup.first_name")} value={first} onChangeText={(v) => { setFirst(v); setFailed(null); }} />
      <Field label={t("signup.last_name")} value={last} onChangeText={(v) => { setLast(v); setFailed(null); }} />
      <Field label={t("signup.numidentif")} keyboardType="number-pad" value={number} onChangeText={(v) => { setNumber(v); setFailed(null); }} hint={t("us.employees_text")} />
      <Button busy={busy} label={t("common.save")} onPress={save} />
      {employee && <Button variant="danger" icon={Trash2} label={t("us.delete_employee")} onPress={remove} />}
    </Sheet>
  );
}

export default function UsersScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const me = useUser();
  const accounts = useLoad(() => api.get<Account[]>("/users/"));
  const employees = useLoad(() => api.get<Employee[]>("/company/"));
  const [tab, setTab] = useState<"accounts" | "employees">("accounts");
  const [query, setQuery] = useState("");
  const [editingAccount, setEditingAccount] = useState<Account | "new" | null>(null);
  const [editingEmployee, setEditingEmployee] = useState<Employee | "new" | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const needle = query.trim().toLowerCase();
  const matches = (...texts: unknown[]) => !needle || texts.join(" ").toLowerCase().includes(needle);
  const shownAccounts = accounts.data?.filter((u) => matches(u.first_name, u.last_name, u.email, u.numidentif));
  const shownEmployees = employees.data?.filter((x) => matches(x.prenomuc, x.nomuc, x.numidentifuc));
  const withAccount = new Set(accounts.data?.map((u) => String(u.numidentif)));

  const finished = (message: string) => {
    setEditingAccount(null);
    setEditingEmployee(null);
    setDone(message);
    accounts.reload();
    employees.reload();
  };
  const add = () => {
    setDone(null);
    if (tab === "accounts") setEditingAccount("new");
    else setEditingEmployee("new");
  };

  return (
    <Screen
      title={t("header.users")}
      back
      refreshing={accounts.refreshing || employees.refreshing}
      onRefresh={() => { accounts.refresh(); employees.refresh(); }}
      action={<IconButton icon={UserPlus} label={t(tab === "accounts" ? "us.Add_User" : "us.Add_user_company")} onPress={add} />}
    >
      {done && <Notice tone="ok">{done}</Notice>}
      <Chips
        value={tab}
        onChange={(value) => { setTab(value); setDone(null); }}
        options={[
          { value: "accounts", label: `${t("us.accounts")} (${accounts.data?.length ?? 0})` },
          { value: "employees", label: `${t("us.employees")} (${employees.data?.length ?? 0})` },
        ]}
      />
      <T variant="small" muted>{t(tab === "accounts" ? "us.accounts_text" : "us.employees_text")}</T>
      <SearchField value={query} onChange={setQuery} placeholder={t("us.search")} />

      {tab === "accounts" && (
        <>
          <ListState data={shownAccounts} failed={accounts.failed} empty={t("us.no_result")} onRetry={accounts.reload} />
          {shownAccounts?.map((u) => (
            <Card key={u.id} onPress={() => { setDone(null); setEditingAccount(u); }}>
              <Row gap={12}>
                <View style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: colors.accentSoft }}>
                  <T variant="strong" color={colors.accentText}>{`${u.first_name[0] ?? ""}${u.last_name[0] ?? ""}`.toUpperCase() || "?"}</T>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="strong">{personName(u)}</T>
                  <T variant="small" muted lines={1}>{u.email}</T>
                </View>
              </Row>
              <Row wrap gap={8}>
                <Badge tone={u.role === "Admin" || u.role === "Responsable" ? "info" : "neutral"} label={t(ROLE[u.role] ?? u.role)} />
                <T variant="small" muted>{`${t("signup.numidentif")} ${u.numidentif}`}</T>
              </Row>
            </Card>
          ))}
        </>
      )}

      {tab === "employees" && (
        <>
          <ListState data={shownEmployees} failed={employees.failed} empty={t("us.no_result")} onRetry={employees.reload} />
          {shownEmployees?.map((x) => (
            <Card key={x.id} onPress={() => { setDone(null); setEditingEmployee(x); }}>
              <Row between>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="strong">{`${x.prenomuc} ${x.nomuc}`}</T>
                  <T variant="small" muted>{`${t("signup.numidentif")} ${x.numidentifuc}`}</T>
                </View>
                {withAccount.has(String(x.numidentifuc))
                  ? <Badge tone="ok" label={t("us.account_yes")} />
                  : <Badge tone="neutral" label={t("us.account_no")} />}
              </Row>
            </Card>
          ))}
        </>
      )}

      {editingAccount && (
        <AccountSheet
          account={editingAccount === "new" ? null : editingAccount}
          self={editingAccount !== "new" && editingAccount.id === me.id}
          onDone={finished}
          onClose={() => setEditingAccount(null)}
        />
      )}
      {editingEmployee && (
        <EmployeeSheet employee={editingEmployee === "new" ? null : editingEmployee} onDone={finished} onClose={() => setEditingEmployee(null)} />
      )}
    </Screen>
  );
}
