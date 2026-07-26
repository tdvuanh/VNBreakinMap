import { LocationStatus } from "@/lib/types";

const LABEL: Record<LocationStatus, string> = {
  approved: "Đã duyệt",
  pending: "Chờ duyệt",
  rejected: "Từ chối",
  removed: "Đã gỡ",
};

const CLASS: Record<LocationStatus, string> = {
  approved: "bg-success-bg text-success",
  pending: "bg-warning-bg text-warning",
  rejected: "bg-danger-bg text-danger",
  removed: "bg-surface-soft text-ink-mute",
};

export default function StatusBadge({ status, note }: { status: LocationStatus; note?: string | null }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold ${CLASS[status]}`}>
      {LABEL[status]}
      {status === "rejected" && note ? ` — ${note}` : ""}
    </span>
  );
}
