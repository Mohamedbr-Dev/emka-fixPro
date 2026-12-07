import { useState } from "react";
import { View } from "react-native";
import { useTranslation } from "react-i18next";
import accountErrors from "../accountErrors";
import api from "../client";
import { useSession, useUser } from "../session";
import { ROLE } from "../status";
import { personName } from "../types";
import { Avatar, Badge, Button, Card, Field, Notice, Screen, T } from "../ui";

const FIELDS = ["first_name", "last_name", "email", "numtel"] as const;
type Values = Record<(typeof FIELDS)[number], string>;

export default function ProfileScreen() {
  const { t } = useTranslation();
  const user = useUser();
  const { reloadUser } = useSession();
  const initial = (): Values => ({ first_name: user.first_name, last_name: user.last_name, email: user.email, numtel: user.numtel ?? "" });
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const changed = FIELDS.some((name) => values[name].trim() !== initial()[name]);

  const field = (name: (typeof FIELDS)[number]) => ({
    value: values[name],
    error: errors[name],
    editable: !user.demo,
    onChangeText: (value: string) => {
      setValues({ ...values, [name]: value });
      setSaved(false);
      setErrors(({ [name]: _fixed, form: _form, ...others }) => others);
    },
  });

  const save = async () => {
    const missing = (["first_name", "last_name", "email"] as const).filter((name) => !values[name].trim());
    if (missing.length) return setErrors(Object.fromEntries(missing.map((name) => [name, t("mobile.required")])));
    const data = new FormData(); // the only format this endpoint reads
    FIELDS.forEach((name) => data.append(name, values[name].trim()));
    setBusy(true);
    try {
      await api.patch(`/utilisateurs/${user.id}/`, data);
      await reloadUser();
      setSaved(true);
    } catch (error) {
      setErrors(accountErrors(error, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={t("profile.profile_user")} back>
      <Card style={{ alignItems: "center", gap: 6, paddingVertical: 24 }}>
        <Avatar person={user} size={76} />
        <T variant="heading" style={{ marginTop: 6, textAlign: "center" }}>{personName(user)}</T>
        <Badge tone="info" label={ROLE[user.role] ? t(ROLE[user.role]) : user.role} />
        {user.numidentif ? <T variant="small" muted>{`${t("signup.numidentif")} ${user.numidentif}`}</T> : null}
      </Card>

      {user.demo && <Notice tone="info">{t("demo.no_profile")}</Notice>}
      {saved && <Notice tone="ok">{t("profile.saved")}</Notice>}
      {errors.form && <Notice tone="danger">{errors.form}</Notice>}

      <View style={{ gap: 14 }}>
        <Field label={t("signup.first_name")} autoComplete="given-name" {...field("first_name")} />
        <Field label={t("signup.last_name")} autoComplete="family-name" {...field("last_name")} />
        <Field label={t("signup.email")} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" {...field("email")} />
        <Field label={t("signup.numtel")} keyboardType="phone-pad" autoComplete="tel" {...field("numtel")} />
      </View>
      {!user.demo && <Button busy={busy} disabled={!changed} label={t("common.save")} onPress={save} />}
    </Screen>
  );
}
