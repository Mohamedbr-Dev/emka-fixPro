import { useEffect, useState } from "react";
import { BackHandler, KeyboardAvoidingView, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft, ArrowRight, Circle, CircleCheck, CircleX, ClipboardList, Package, Wrench } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import accountErrors from "../accountErrors";
import api from "../client";
import { PASSWORD_RULES } from "../passwordRules";
import { useTheme } from "../theme";
import { Button, Field, IconButton, Notice, Option, Row, T, useDirection } from "../ui";

// Written out in full: the locale sync only copies the texts it finds in the code.
const ROLES = [
  { id: "Operateur", icon: ClipboardList, name: "role_selection.role_operateur", text: "signup.role_operateur" },
  { id: "Technicien", icon: Wrench, name: "role_selection.role_technicien", text: "signup.role_technicien" },
  { id: "Magasinier", icon: Package, name: "role_selection.role_magasinier", text: "signup.role_magasinier" },
];
const EMPTY = { first_name: "", last_name: "", numidentif: "", numtel: "", email: "", password: "", confirm: "" };

// Only employees the administrator registered can sign up: the API checks the name and number.
export default function SignupScreen({ onBack, onDone, onDemo }: { onBack: () => void; onDone: () => void; onDemo: () => void }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const rtl = useDirection() === "rtl";
  const [values, setValues] = useState(EMPTY);
  const [role, setRole] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { onBack(); return true; });
    return () => sub.remove();
  }, [onBack]);

  const field = (name: keyof typeof EMPTY) => ({
    value: values[name],
    error: errors[name],
    onChangeText: (value: string) => {
      setValues({ ...values, [name]: value });
      setErrors(({ [name]: _fixed, form: _form, ...others }) => others);
    },
  });

  const submit = async () => {
    const missing = (["first_name", "last_name", "numidentif", "email", "password"] as const).filter((name) => !values[name].trim());
    if (!role) return setErrors({ form: t("signup.error.role_required") });
    if (missing.length) return setErrors(Object.fromEntries(missing.map((name) => [name, t("mobile.required")])));
    if (!PASSWORD_RULES.every((rule) => rule.met(values))) return setErrors({ password: t("signup.error.password_rules_unmet") });
    if (values.password !== values.confirm) return setErrors({ confirm: t("signup.error.password_mismatch") });

    const data = new FormData();
    (["first_name", "last_name", "numidentif", "numtel", "email"] as const).forEach((name) => data.append(name, values[name].trim()));
    data.append("password", values.password);
    data.append("role", role);
    setBusy(true);
    setErrors({});
    try {
      await api.post("/utilisateurs/", data);
      onDone();
    } catch (error) {
      setErrors(accountErrors(error, t));
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ gap: 16, padding: 24, paddingTop: 12 + insets.top, paddingBottom: 24 + insets.bottom, maxWidth: 520, width: "100%", alignSelf: "center" }}
      >
        <View style={{ marginStart: -10 }}>
          <IconButton icon={rtl ? ArrowRight : ArrowLeft} label={t("mobile.back")} onPress={onBack} />
        </View>
        <View>
          <T variant="title">{t("signup.title")}</T>
          <T muted>{t("signup.subtitle")}</T>
        </View>
        <View style={{ gap: 8, padding: 14, borderRadius: 12, backgroundColor: colors.accentSoft }}>
          <T variant="small">{t("signup.visitor")}</T>
          <Button small variant="ghost" label={`${t("demo.title")} →`} onPress={onDemo} />
        </View>

        {errors.form && <Notice tone="danger">{errors.form}</Notice>}

        <T variant="strong">{t("role_selection.select_role_title")}</T>
        {ROLES.map(({ id, icon, name, text }) => (
          <Option key={id} icon={icon} label={t(name)} detail={t(text)} selected={role === id} onPress={() => { setRole(id); setErrors({}); }} />
        ))}

        <T variant="small" muted style={{ marginTop: 8, fontWeight: "700" }}>{t("signup.section_identity")}</T>
        <Field label={t("signup.first_name")} autoComplete="given-name" {...field("first_name")} />
        <Field label={t("signup.last_name")} autoComplete="family-name" {...field("last_name")} />
        <Field label={t("signup.numidentif")} keyboardType="number-pad" hint={t("signup.numidentif_hint")} {...field("numidentif")} />
        <Field label={t("signup.numtel")} keyboardType="phone-pad" autoComplete="tel" {...field("numtel")} />

        <T variant="small" muted style={{ marginTop: 8, fontWeight: "700" }}>{t("signup.section_access")}</T>
        <Field label={t("signup.email")} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" {...field("email")} />
        <Field label={t("signup.password")} secureTextEntry autoCapitalize="none" autoComplete="new-password" {...field("password")} />
        <Field label={t("signup.confirmPassword")} secureTextEntry autoCapitalize="none" autoComplete="new-password" {...field("confirm")} />
        <View style={{ gap: 6 }}>
          {PASSWORD_RULES.map(({ key, met }) => {
            const ok = met(values);
            const Icon = ok ? CircleCheck : values.password ? CircleX : Circle;
            const ink = ok ? colors.ok : values.password ? colors.danger : colors.muted;
            return (
              <Row key={key} gap={8}>
                <Icon size={16} color={ink} />
                <T variant="small" color={ink}>{t(key)}</T>
              </Row>
            );
          })}
        </View>

        <Button busy={busy} label={t("signup.submit")} onPress={submit} />
        <Row gap={6} style={{ justifyContent: "center" }}>
          <T muted>{t("signup.have_account")}</T>
          <Button small variant="ghost" label={t("home.login")} onPress={onBack} />
        </Row>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
