import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Button } from "@/components/Button";
import { MockReportView, ObjectiveReportView, SpeakingReportView, WritingReportView } from "@/components/test/ReportViews";
import { LoadingScreen, TestShell } from "@/components/test/TestShell";
import { MissingTest } from "@/components/test/screenBits";
import { drillForReport, fixItLabel, openDrill } from "@/components/drill/FixItCard";
import { PracticeAgainLink } from "@/components/drill/PracticeAgainLink";
import { loadReport } from "@/lib/attempts";
import { useReportStore, type Report } from "@/store/useReportStore";

const TITLE: Record<Report["kind"], string> = { objective: "Score & Answer Review", writing: "AI Writing Report", speaking: "AI Speaking Report", mock: "Full Mock Band Report" };

/** Score & Answer Review (Listening/Reading), AI Writing / Speaking Reports and the Full Mock Band Report. */
export default function ReportScreen() {
  const { attemptId } = useLocalSearchParams<{ attemptId: string }>();
  const cached = useReportStore((s) => (attemptId ? s.reports[attemptId] : undefined));
  const [report, setReport] = useState<Report | null | undefined>(cached);

  useEffect(() => {
    if (cached) {
      setReport(cached);
      return;
    }
    let live = true;
    if (!attemptId) setReport(null);
    else
      loadReport(attemptId)
        .then((r) => live && setReport(r))
        .catch(() => live && setReport(null));
    return () => {
      live = false;
    };
  }, [attemptId, cached]);

  if (report === undefined) return <LoadingScreen label="Loading your report…" />;
  if (report === null) return <MissingTest />;

  const done = () => (router.canGoBack() ? router.back() : router.replace("/practice"));
  const again = () => {
    if (report.kind === "mock") router.replace("/mock-exam/session");
    else if (report.kind === "objective") router.replace({ pathname: report.module === "listening" ? "/test/listening/[id]" : "/test/reading/[id]", params: { id: report.testId } });
    else if (report.testId) router.replace({ pathname: report.kind === "writing" ? "/test/writing/[id]" : "/test/speaking/[id]", params: { id: report.testId } });
    else router.replace("/practice/all-tests");
  };

  const fix = attemptId ? drillForReport(report) : null;

  return (
    <TestShell
      title={TITLE[report.kind]}
      onBack={done}
      close
      footerSpace={190}
      footer={
        fix ? (
          // Two primary pills: fix the mistakes now, or carry on.
          <>
            <Button label={fixItLabel(fix.count)} onPress={() => openDrill({ source: "report", module: fix.module, tag: fix.tag, attempt: report.saved && attemptId && !attemptId.startsWith("local-") ? attemptId : null })} />
            <Button label="Done" onPress={done} />
          </>
        ) : (
          <>
            <Button label="Done" onPress={done} />
            <Button label={report.kind === "mock" ? "Take another mock" : "Practice again"} variant="secondary" onPress={again} />
          </>
        )
      }
    >
      {report.kind === "objective" ? <ObjectiveReportView report={report} /> : null}
      {report.kind === "writing" ? <WritingReportView report={report} /> : null}
      {report.kind === "speaking" ? <SpeakingReportView report={report} /> : null}
      {report.kind === "mock" ? <MockReportView report={report} /> : null}
      {fix ? <PracticeAgainLink label={report.kind === "mock" ? "Take another mock" : "Practice this test again"} onPress={again} /> : null}
    </TestShell>
  );
}
