import { ReactNode, useState } from "react";
import {
  ActivityIndicator, KeyboardAvoidingView, Modal, Pressable, RefreshControl, ScrollView, StyleProp, Text,
  TextInput, TextInputProps, TextStyle, View, ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Info, LucideIcon, Search, X } from "lucide-react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme";

export const useDirection = () => (useTranslation().i18n.language === "ar" ? "rtl" : "ltr");

type Variant = "title" | "heading" | "strong" | "body" | "small" | "value";
const TYPE: Record<Variant, TextStyle> = {
  title: { fontSize: 24, lineHeight: 32, fontWeight: "700" },
  heading: { fontSize: 17, lineHeight: 24, fontWeight: "600" },
  strong: { fontSize: 15, lineHeight: 22, fontWeight: "600" },
  body: { fontSize: 15, lineHeight: 22 },
  small: { fontSize: 13, lineHeight: 19 },
  value: { fontSize: 24, lineHeight: 30, fontWeight: "700" },
};

export function T({ children, variant = "body", muted, color, lines, style }: {
  children: ReactNode;
  variant?: Variant;
  muted?: boolean;
  color?: string;
  lines?: number;
  style?: StyleProp<TextStyle>;
}) {
  const { colors } = useTheme();
  // numbers and Latin names too: a text alone would follow its own script
  const textAlign = useDirection() === "rtl" ? "right" : "left";
  return (
    <Text numberOfLines={lines} style={[TYPE[variant], { textAlign, color: color ?? (muted ? colors.muted : colors.text) }, style]}>
      {children}
    </Text>
  );
}

export function Row({ children, gap = 10, wrap, between, style }: {
  children: ReactNode;
  gap?: number;
  wrap?: boolean;
  between?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap, flexWrap: wrap ? "wrap" : "nowrap" }, between && { justifyContent: "space-between" }, style]}>
      {children}
    </View>
  );
}

export function Screen({ title, back, action, children, refreshing, onRefresh, footer }: {
  title: string;
  back?: boolean;
  action?: ReactNode;
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  footer?: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { t } = useTranslation();
  const rtl = useDirection() === "rtl";
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      <View style={{ paddingTop: insets.top, backgroundColor: colors.surface, borderBottomWidth: 1, borderColor: colors.border }}>
        <Row style={{ minHeight: 56, paddingHorizontal: 16 }} gap={8}>
          {back && (
            <IconButton icon={rtl ? ArrowRight : ArrowLeft} label={t("mobile.back")} onPress={() => navigation.goBack()} style={{ marginStart: -10 }} />
          )}
          <T variant="heading" lines={1} style={{ flex: 1 }}>{title}</T>
          {action}
        </Row>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 24 + (back ? insets.bottom : 0) }}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={colors.accent} /> : undefined}
      >
        {children}
      </ScrollView>
      {footer && (
        <View style={{ padding: 16, paddingBottom: 16 + insets.bottom, backgroundColor: colors.surface, borderTopWidth: 1, borderColor: colors.border }}>
          {footer}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

export function Card({ children, onPress, style }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const base: ViewStyle = { padding: 16, gap: 8, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface };
  return onPress
    ? <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [base, pressed && { backgroundColor: colors.surface2 }, style]}>{children}</Pressable>
    : <View style={[base, style]}>{children}</View>;
}

type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";

export function Button({ label, onPress, icon: Icon, variant = "primary", busy, disabled, small }: {
  label: string;
  onPress: () => void;
  icon?: LucideIcon;
  variant?: ButtonVariant;
  busy?: boolean;
  disabled?: boolean;
  small?: boolean;
}) {
  const { colors } = useTheme();
  const ink = { primary: colors.onAccent, secondary: colors.text, danger: colors.danger, ghost: colors.accentText }[variant];
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
        minHeight: small ? 40 : 48, paddingHorizontal: small ? 14 : 18, borderRadius: 10,
        borderWidth: variant === "secondary" || variant === "danger" ? 1 : 0,
        borderColor: variant === "danger" ? colors.danger : colors.borderStrong,
        backgroundColor: variant === "primary" ? colors.accent : pressed ? colors.surface2 : "transparent",
        opacity: off ? 0.55 : pressed && variant === "primary" ? 0.85 : 1,
      })}
    >
      {busy ? <ActivityIndicator size="small" color={ink} /> : Icon && <Icon size={18} color={ink} />}
      <Text style={{ color: ink, fontSize: small ? 14 : 15, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ icon: Icon, label, onPress, style, badge }: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  badge?: number;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [{ width: 44, height: 44, alignItems: "center", justifyContent: "center", borderRadius: 10, backgroundColor: pressed ? colors.surface2 : "transparent" }, style]}
    >
      <Icon size={22} color={colors.text} />
      {badge ? (
        <View style={{ position: "absolute", top: 2, end: 0, minWidth: 19, paddingHorizontal: 5, borderRadius: 10, backgroundColor: "#c62828" }}>
          <Text style={{ color: "#fff", fontSize: 12, lineHeight: 19, fontWeight: "700", textAlign: "center" }}>{badge > 99 ? "99+" : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export type Tone = "ok" | "warn" | "danger" | "info" | "neutral";

export function useTone(tone: Tone) {
  const { colors } = useTheme();
  return {
    ok: { ink: colors.ok, soft: colors.okSoft },
    warn: { ink: colors.warn, soft: colors.warnSoft },
    danger: { ink: colors.danger, soft: colors.dangerSoft },
    info: { ink: colors.accentText, soft: colors.accentSoft },
    neutral: { ink: colors.muted, soft: colors.neutralSoft },
  }[tone];
}

export function Badge({ tone, label }: { tone: Tone; label: string }) {
  const { ink, soft } = useTone(tone);
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 2, borderRadius: 999, backgroundColor: soft }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: ink }} />
      <Text style={{ color: ink, fontSize: 13, lineHeight: 19, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}

export function Notice({ tone, children }: { tone: Tone; children: ReactNode }) {
  const { ink, soft } = useTone(tone);
  const Icon = tone === "ok" ? CircleCheck : tone === "info" || tone === "neutral" ? Info : CircleAlert;
  return (
    <View accessibilityRole="alert" style={{ flexDirection: "row", gap: 10, padding: 12, borderRadius: 10, backgroundColor: soft }}>
      <Icon size={18} color={ink} style={{ marginTop: 2 }} />
      <T color={ink} style={{ flex: 1 }}>{children}</T>
    </View>
  );
}

export function Loading() {
  const { colors } = useTheme();
  return <ActivityIndicator size="large" color={colors.accent} style={{ marginVertical: 40 }} />;
}

export function Empty({ text }: { text: string }) {
  return <T muted style={{ textAlign: "center", marginVertical: 32 }}>{text}</T>;
}

// What a list shows before, instead of, or without its content.
export function ListState({ data, failed, empty, onRetry }: {
  data: unknown[] | null | undefined;
  failed: boolean;
  empty: string;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  if (failed && !data) {
    return (
      <>
        <Notice tone="danger">{t("login.unreachable")}</Notice>
        <Button variant="secondary" label={t("mobile.retry")} onPress={onRetry} />
      </>
    );
  }
  if (!data) return <Loading />;
  return data.length === 0 ? <Empty text={empty} /> : null;
}

export function Field({ label, hint, error, style, ...input }: TextInputProps & { label: string; hint?: string; error?: string | null }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const textAlign = useDirection() === "rtl" ? "right" : "left";
  return (
    <View style={{ gap: 6 }}>
      <T variant="strong">{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        {...input}
        onFocus={(e) => { setFocused(true); input.onFocus?.(e); }}
        onBlur={(e) => { setFocused(false); input.onBlur?.(e); }}
        style={[
          {
            minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, borderWidth: focused ? 2 : 1, borderRadius: 10, fontSize: 16,
            borderColor: error ? colors.danger : focused ? colors.accent : colors.borderStrong, backgroundColor: colors.surface, color: colors.text, textAlign,
          },
          input.multiline && { minHeight: 130, textAlignVertical: "top" },
          style,
        ]}
      />
      {error ? <T variant="small" color={colors.danger}>{error}</T> : hint ? <T variant="small" muted>{hint}</T> : null}
    </View>
  );
}

export function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const { colors } = useTheme();
  const textAlign = useDirection() === "rtl" ? "right" : "left";
  return (
    <Row style={{ paddingHorizontal: 12, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 10, backgroundColor: colors.surface }}>
      <Search size={18} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        accessibilityLabel={placeholder}
        placeholderTextColor={colors.muted}
        style={{ flex: 1, minHeight: 46, fontSize: 16, color: colors.text, textAlign }}
      />
    </Row>
  );
}

export function Chips<V extends string>({ options, value, onChange, wrap = true }: {
  options: { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
  wrap?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Row wrap={wrap} gap={8}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: on ? colors.accent : colors.border, backgroundColor: on ? colors.accentSoft : colors.surface }}
          >
            <Text style={{ color: on ? colors.accentText : colors.muted, fontSize: 14, fontWeight: "600" }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </Row>
  );
}

// A panel rising from the bottom of the screen.
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const direction = useDirection(); // a modal is outside the app's root view
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1, justifyContent: "flex-end", direction }} behavior="padding">
        <Pressable accessibilityLabel={t("common.close")} onPress={onClose} style={{ position: "absolute", top: 0, bottom: 0, start: 0, end: 0, backgroundColor: "rgba(0,0,0,0.5)" }} />
        <View style={{ maxHeight: "85%", borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: colors.surface }}>
          <Row between style={{ paddingStart: 20, paddingEnd: 10, paddingTop: 10 }}>
            <T variant="heading" style={{ flex: 1 }}>{title}</T>
            <IconButton icon={X} label={t("common.close")} onPress={onClose} />
          </Row>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 8, paddingBottom: 20 + insets.bottom, gap: 12 }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function Option({ label, detail, selected, onPress, icon: Icon, chevron, count }: {
  label: string;
  detail?: string;
  selected?: boolean;
  onPress: () => void;
  icon?: LucideIcon;
  chevron?: boolean; // it opens another screen
  count?: number;
}) {
  const { colors } = useTheme();
  const Chevron = useDirection() === "rtl" ? ChevronLeft : ChevronRight;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row", alignItems: "center", gap: 14, minHeight: 52, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, borderWidth: 1,
        borderColor: selected ? colors.accent : colors.border, backgroundColor: selected ? colors.accentSoft : pressed ? colors.surface2 : colors.surface,
      })}
    >
      {Icon && (
        <View style={{ width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.accentSoft }}>
          <Icon size={20} color={colors.accentText} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <T variant="strong">{label}</T>
        {detail ? <T variant="small" muted>{detail}</T> : null}
      </View>
      {count ? (
        <View style={{ minWidth: 22, paddingHorizontal: 7, borderRadius: 11, backgroundColor: colors.danger }}>
          <Text style={{ color: colors.surface, fontSize: 12, lineHeight: 22, fontWeight: "700", textAlign: "center" }}>{count > 99 ? "99+" : count}</Text>
        </View>
      ) : null}
      {chevron && <Chevron size={20} color={colors.muted} />}
    </Pressable>
  );
}

// A small heading above a group of options.
export function Section({ children }: { children: ReactNode }) {
  const ltr = useDirection() === "ltr"; // spacing would break the joined Arabic letters
  return <T variant="small" muted style={{ marginTop: 6, marginBottom: -4, fontWeight: "700", textTransform: "uppercase", letterSpacing: ltr ? 0.6 : 0 }}>{children}</T>;
}

// The person's initials on a soft disc.
export function Avatar({ person, size = 44 }: { person: { first_name: string; last_name: string; username?: string }; size?: number }) {
  const { colors } = useTheme();
  const initials = `${person.first_name?.[0] ?? ""}${person.last_name?.[0] ?? ""}`.toUpperCase() || (person.username?.[0] ?? "?").toUpperCase();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: colors.accentSoft, borderWidth: 1, borderColor: colors.accent }}>
      <Text style={{ color: colors.accentText, fontSize: size * 0.38, fontWeight: "700" }}>{initials}</Text>
    </View>
  );
}

export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={{ gap: 2, minWidth: "44%", flexGrow: 1 }}>
      <T variant="small" muted>{label}</T>
      {typeof children === "string" ? <T variant="strong">{children}</T> : children}
    </View>
  );
}
