import { useTranslation } from "react-i18next";

// Phase 2: หน้าโครง ส่วนเนื้อหาครบ 5 ส่วนทำใน Phase 4
export function TodayPage() {
  const { t } = useTranslation();
  return (
    <div>
      <h1 className="text-2xl font-semibold">{t("placeholder.todayTitle")}</h1>
      <section id="todo" className="mt-6" />
    </div>
  );
}
