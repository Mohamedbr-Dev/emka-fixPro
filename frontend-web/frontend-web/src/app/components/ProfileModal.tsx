"use client";

import { FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../context/AuthContext";
import { updateUser as saveUser } from "../services/authService";
import accountErrors from "../utils/accountError";
import personName from "../utils/personName";
import { RoleName } from "./status";
import { Alert, Avatar, Button, Field, ImagePicker, Modal, ui, useToast } from "./ui";

const FIELDS = ["first_name", "last_name", "email", "numtel"] as const;

export default function ProfileModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation("common");
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const [values, setValues] = useState(() =>
    Object.fromEntries(FIELDS.map((f) => [f, user?.[f] ?? ""])) as Record<(typeof FIELDS)[number], string>);
  const [photo, setPhoto] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const data = new FormData();
    FIELDS.forEach((f) => data.append(f, values[f]));
    if (photo[0]) data.append("image", photo[0]);
    setBusy(true);
    try {
      updateUser({ ...user, ...(await saveUser(user, data)) });
      toast(t("profile.saved"));
      onClose();
    } catch (err: any) {
      setErrors(accountErrors(err.response?.data, t));
      setBusy(false);
    }
  };

  return (
    <Modal title={t("profile.profile_user")} onClose={onClose}>
      <div className={ui.person}>
        <Avatar person={user} size={56} />
        <div>
          <strong>{personName(user)}</strong>
          <span className={ui.sub}><RoleName role={user.role} /> · {t("signup.numidentif")} {user.numidentif}</span>
        </div>
      </div>
      <form className={ui.form} onSubmit={submit}>
        {user.demo && <Alert tone="info">{t("demo.no_profile")}</Alert>}
        {errors.form && <Alert tone="danger">{errors.form}</Alert>}
        <div className={ui.row}>
          {FIELDS.map((f) => (
            <Field key={f} label={t(`signup.${f}`)} error={errors[f]}>
              <input
                type={f === "email" ? "email" : f === "numtel" ? "tel" : "text"}
                required={f !== "numtel"}
                value={values[f]}
                onChange={(e) => setValues({ ...values, [f]: e.target.value })}
              />
            </Field>
          ))}
        </div>
        <ImagePicker files={photo} onChange={setPhoto} max={1} />
        {errors.image && <p className={ui.fieldError}>{errors.image}</p>}
        <div className={ui.formActions}>
          <Button variant="secondary" onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" busy={busy} disabled={user.demo}>{t("common.save")}</Button>
        </div>
      </form>
    </Modal>
  );
}
