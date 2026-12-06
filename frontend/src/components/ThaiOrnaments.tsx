/** เครื่องประดับลายไทยสีทอง สำหรับหน้าเข้าสู่ระบบและสมัครสมาชิก */

const GOLD = "#ffd34d";

/** กนกมุมการ์ด 4 มุม */
export function ThaiCorners() {
  const art = (
    <svg viewBox="0 0 60 60" fill="none" aria-hidden="true">
      <path
        d="M4,56 C4,30 14,12 38,4 C26,16 20,28 18,42 C26,30 36,22 50,18 C34,28 24,40 20,56"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
      />
      <circle cx={10} cy={50} r={2.2} fill="currentColor" />
    </svg>
  );
  return (
    <>
      {(["tl", "tr", "bl", "br"] as const).map((pos) => (
        <span key={pos} className={`thai-corner thai-corner--${pos}`} aria-hidden="true">
          {art}
        </span>
      ))}
    </>
  );
}

/** เส้นดาวห้าแฉก — คำนวณจุดยอดสลับรัศมีนอก/ใน */
function starPath(cx: number, cy: number, outer: number, inner: number) {
  return (
    Array.from({ length: 10 }, (_, i) => {
      const angle = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? inner : outer;
      return `${i ? "L" : "M"}${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
    }).join("") + "Z"
  );
}

const HALF_STAR = starPath(105, 31, 26, 10.5);

/**
 * ครึ่งดาว — มาจากชื่อแบรนด์ HAFTSTAR
 * ซีกซ้ายทึบไล่เฉดทอง ซีกขวาเหลือแต่เส้นขอบ วางเหนือหัวข้อหน้า
 */
export function ThaiCrest() {
  return (
    <svg className="thai-crest" width="210" height="60" viewBox="0 0 210 60" fill="none" aria-hidden="true">
      <defs>
        <clipPath id="thai-half">
          <rect x="0" y="0" width="105" height="60" />
        </clipPath>
      </defs>

      <path d="M6,31 H64" stroke={GOLD} strokeWidth={1.1} opacity={0.5} />
      <path d="M146,31 H204" stroke={GOLD} strokeWidth={1.1} opacity={0.5} />

      <path d={HALF_STAR} fill={GOLD} clipPath="url(#thai-half)" />
      <path d={HALF_STAR} fill="none" stroke={GOLD} strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}

/** กรอบมุมทองรอบ QR */
export function ThaiBrackets() {
  const art = (
    <svg viewBox="0 0 30 30" fill="none" aria-hidden="true">
      <path d="M29,1 H10 C5,1 1,5 1,10 V29" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
      <circle cx={5} cy={5} r={2} fill="currentColor" />
    </svg>
  );
  return (
    <>
      {(["tl", "tr", "bl", "br"] as const).map((pos) => (
        <span key={pos} className={`thai-bracket thai-bracket--${pos}`} aria-hidden="true">
          {art}
        </span>
      ))}
    </>
  );
}
