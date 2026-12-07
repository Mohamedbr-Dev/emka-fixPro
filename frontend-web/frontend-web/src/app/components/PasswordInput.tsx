"use client";

import { InputHTMLAttributes, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { IconButton } from "./ui";
import styles from "../styles/auth.module.css";

export default function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const { t } = useTranslation("common");
  const [visible, setVisible] = useState(false);
  return (
    <div className={styles.password}>
      <input {...props} type={visible ? "text" : "password"} />
      <IconButton label={t(visible ? "login.hide_password" : "login.show_password")} onClick={() => setVisible(!visible)}>
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </IconButton>
    </div>
  );
}
