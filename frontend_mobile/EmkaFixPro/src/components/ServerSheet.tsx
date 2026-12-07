import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import api, { DEFAULT_SERVER } from "../client";
import { Button, Field, Sheet } from "../ui";

export default function ServerSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { t } = useTranslation();
  const [address, setAddress] = useState("");
  useEffect(() => { api.server().then((s) => setAddress(s === DEFAULT_SERVER ? "" : s)); }, []);

  const save = async () => {
    await api.setServer(address);
    onSaved();
    onClose();
  };

  return (
    <Sheet title={t("mobile.server")} onClose={onClose}>
      <Field
        label={t("mobile.server")}
        hint={t("mobile.server_hint")}
        value={address}
        onChangeText={setAddress}
        placeholder={DEFAULT_SERVER}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        style={{ textAlign: "left", writingDirection: "ltr" }}
      />
      <Button label={t("common.save")} onPress={save} />
    </Sheet>
  );
}
