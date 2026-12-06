import { useShop } from "../store/shop";

/** เลือกประเภทเกมได้หลายหมวด — ใช้ทั้งหน้าอัปโหลดและหน้าต่างแก้ไขเกม */
export default function GenrePicker({
  value,
  onChange,
  id = "genre-picker",
}: {
  value: string[];
  onChange: (genres: string[]) => void;
  id?: string;
}) {
  const shop = useShop();

  const toggle = (name: string) =>
    onChange(value.includes(name) ? value.filter((g) => g !== name) : [...value, name]);

  return (
    <div className="field">
      <span id={`${id}-label`} style={{ fontSize: 14, color: "var(--text-muted)" }}>
        ประเภท (เลือกได้หลายหมวด)
      </span>
      <div className="row" role="group" aria-labelledby={`${id}-label`} style={{ gap: 8 }}>
        {shop.categories.map((name) => {
          const picked = value.includes(name);
          return (
            <button
              key={name}
              type="button"
              className={picked ? "chip is-active" : "chip"}
              aria-pressed={picked}
              onClick={() => toggle(name)}
            >
              {name}
            </button>
          );
        })}
      </div>
      <span className="field__hint">
        {value.length > 0 ? `เลือกแล้ว ${value.length} หมวด: ${value.join(" · ")}` : "ยังไม่ได้เลือกหมวด"}
      </span>
    </div>
  );
}
