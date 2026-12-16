export type ApplicationStatus =
  | "interested"
  | "waiting"
  | "interview"
  | "offer"
  | "accepted"
  | "rejected"
  | "declined"
  | "withdrawn";

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  "interested",
  "waiting",
  "interview",
  "offer",
  "accepted",
  "rejected",
  "declined",
  "withdrawn",
];

// กลุ่มสีตาม DESIGN.md › A12
export function statusBadgeClass(status: ApplicationStatus): string {
  switch (status) {
    case "interested":
      return "bg-status-interested-bg text-status-interested-fg";
    case "waiting":
      return "bg-status-waiting-bg text-status-waiting-fg";
    case "interview":
      return "bg-status-interview-bg text-status-interview-fg";
    case "offer":
    case "accepted":
      return "bg-status-offer-bg text-status-offer-fg";
    case "rejected":
    case "declined":
    case "withdrawn":
      return "bg-status-closed-bg text-status-closed-fg";
  }
}

// สถานะถัดไปที่แนะนำตาม DESIGN.md › B6 (ผู้ใช้ยังเลือกสถานะอื่นได้เพื่อแก้ข้อมูล)
export function recommendedNextStatuses(current: ApplicationStatus): ApplicationStatus[] {
  switch (current) {
    case "interested":
      return ["waiting"];
    case "waiting":
      return ["interview", "rejected", "withdrawn"];
    case "interview":
      return ["offer", "rejected", "withdrawn"];
    case "offer":
      return ["accepted", "declined", "withdrawn"];
    default:
      return [];
  }
}
