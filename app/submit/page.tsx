"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { useStore } from "@/lib/store";
import TopBar from "@/components/TopBar";
import MapView from "@/components/MapView";

const DEFAULT_POS = { lat: 10.7877, lng: 106.6917 };

export default function SubmitPage() {
  const router = useRouter();
  const { addLocation } = useStore();

  const [name, setName] = useState("");
  const [floorType, setFloorType] = useState("");
  const [activeHours, setActiveHours] = useState("");
  const [description, setDescription] = useState("");
  const [hasShelter, setHasShelter] = useState(false);
  const [facebookGroup, setFacebookGroup] = useState("");
  const [pos, setPos] = useState(DEFAULT_POS);

  const canSubmit = name.trim().length > 0 && floorType.trim().length > 0;

  const handleSubmit = () => {
    if (!canSubmit) return;
    addLocation({
      name: name.trim(),
      description: description.trim(),
      lat: pos.lat,
      lng: pos.lng,
      address: `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}`,
      city: "TP.HCM",
      floorType: floorType.trim(),
      hasShelter,
      activeHours: activeHours.trim() || "Chưa rõ giờ hoạt động",
      facebookGroup: facebookGroup.trim() || null,
    });
    router.push("/my-locations");
  };

  return (
    <div className="flex flex-1 flex-col">
      <TopBar title="Thêm địa điểm" backHref="/" />

      <div className="flex-1 overflow-y-auto pt-3">
        <div className="relative mx-4 mb-3 h-32">
          <MapView locations={[]} pickable pickedPosition={pos} onPick={setPos} center={[DEFAULT_POS.lng, DEFAULT_POS.lat]} />
        </div>
        <p className="mb-3 px-4 text-center text-[10.5px] text-ink-mute">
          Bấm hoặc kéo pin trên bản đồ để chọn đúng vị trí.
        </p>

        <Field label="Tên địa điểm">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="VD: Công viên Lê Văn Tám"
            className="h-11 w-full rounded-xl2 border border-border bg-surface px-3.5 text-[12.5px] outline-none focus:border-accent"
          />
        </Field>

        <Field label="Loại sàn / mái che">
          <input
            value={floorType}
            onChange={(e) => setFloorType(e.target.value)}
            placeholder="VD: Sàn gạch, có mái che"
            className="h-11 w-full rounded-xl2 border border-border bg-surface px-3.5 text-[12.5px] outline-none focus:border-accent"
          />
        </Field>

        <Field label="Giờ hoạt động">
          <input
            value={activeHours}
            onChange={(e) => setActiveHours(e.target.value)}
            placeholder="VD: 18:00 – 22:00 hằng ngày"
            className="h-11 w-full rounded-xl2 border border-border bg-surface px-3.5 text-[12.5px] outline-none focus:border-accent"
          />
        </Field>

        <Field label="Nhóm cộng đồng trên Facebook (không bắt buộc)">
          <input
            value={facebookGroup}
            onChange={(e) => setFacebookGroup(e.target.value)}
            placeholder="VD: Breaking Sài Gòn Crew"
            className="h-11 w-full rounded-xl2 border border-border bg-surface px-3.5 text-[12.5px] outline-none focus:border-accent"
          />
        </Field>

        <Field label="Mô tả ngắn">
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Không gian rộng, nền phẳng, gần trạm xe buýt..."
            rows={3}
            className="w-full rounded-xl2 border border-border bg-surface px-3.5 py-2.5 text-[12.5px] outline-none focus:border-accent"
          />
        </Field>

        <label className="mx-4 mb-3 flex items-center gap-2 text-[12px]">
          <input type="checkbox" checked={hasShelter} onChange={(e) => setHasShelter(e.target.checked)} />
          Có mái che
        </label>

        <div className="mx-4 mb-3 flex h-[74px] items-center justify-center gap-2 rounded-2xl border border-dashed border-border text-[12px] text-ink-mute">
          <Camera size={18} className="opacity-60" /> Thêm ảnh (tối đa 3) — chưa hỗ trợ trong bản demo
        </div>

        <p className="mx-4 mb-2 text-center text-[10.5px] text-ink-mute">
          Địa điểm sẽ hiển thị công khai trên bản đồ sau khi được admin duyệt.
        </p>
      </div>

      <div className="flex-shrink-0 p-4 pb-6">
        <button
          disabled={!canSubmit}
          onClick={handleSubmit}
          className="h-12 w-full rounded-xl2 bg-accent text-[13.5px] font-bold text-white disabled:opacity-40"
        >
          Gửi để duyệt
        </button>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3.5 px-4">
      <span className="mb-1.5 block text-[11px] font-bold text-ink-mute">{label}</span>
      {children}
    </div>
  );
}
