import { View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import { PROBLEM, SEVERITY, Status } from "../status";
import type { Problem } from "../types";
import { Card, Row, T, useTone } from "../ui";

export default function ProblemCard({ problem }: { problem: Problem }) {
  const { i18n } = useTranslation();
  const navigation = useNavigation();
  // the severity at a glance, on the edge of the card
  const edge = useTone(SEVERITY[problem.ai_severity ?? ""]?.tone ?? "neutral").ink;
  return (
    // a strip rather than a border: a row follows the language's direction everywhere
    <Card onPress={() => navigation.navigate("Problem", { id: problem.id })} style={{ flexDirection: "row", padding: 0, gap: 0, overflow: "hidden" }}>
      <View style={{ width: 4, backgroundColor: edge }} />
      <View style={{ flex: 1, padding: 16, gap: 8 }}>
        <Row between>
          <T variant="strong" lines={1} style={{ flex: 1 }}>{problem.machine.nom}</T>
          <T variant="small" muted>#{problem.id}</T>
        </Row>
        <T muted lines={2}>{problem.description}</T>
        <Row wrap gap={8}>
          <Status of={SEVERITY} value={problem.ai_severity} />
          <Status of={PROBLEM} value={problem.status} />
          <T variant="small" muted>{new Date(problem.dateSignalement).toLocaleDateString(i18n.language, { day: "numeric", month: "short" })}</T>
        </Row>
      </View>
    </Card>
  );
}
