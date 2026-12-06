/**
 * ลายไทยสีทองสำหรับพื้นหลัง — วาดด้วย SVG ล้วน ไม่มีไฟล์รูป
 *
 *   ประจำยาม  ดอกสี่กลีบในกรอบข้าวหลามตัด ปูเป็นลายต่อเนื่องทั้งพื้น
 *   กนก       ลายเปลวม้วน อยู่มุมบนซ้ายและขวา
 *   กรวยเชิง  แถบยอดแหลมด้านล่าง (เฉพาะแบบ full)
 *
 * วางทับพื้นหลังแบบ fixed และคลิกทะลุได้ จึงไม่รบกวนการใช้งาน
 */

const GOLD = "#ffd34d";
const SPIRE_W = 62;
const SPIRES = 27;

/** กรวยเชิง 1 ยอด — ทรงดอกบัวตูมปลายแหลม มีลายซ้อนข้างในและหางม้วนสองข้าง */
function Spire({ x, base, w, h }: { x: number; base: number; w: number; h: number }) {
  const half = w / 2;
  const tip = base - h;
  return (
    <g transform={`translate(${x},0)`}>
      <path
        d={`M${-half},${base} C${-half * 0.98},${base - h * 0.42} ${-half * 0.44},${base - h * 0.74} 0,${tip} C${half * 0.44},${base - h * 0.74} ${half * 0.98},${base - h * 0.42} ${half},${base} Z`}
        fill="url(#thai-gold)"
        stroke={GOLD}
        strokeWidth={1.1}
      />
      <path
        d={`M${-half * 0.55},${base} C${-half * 0.54},${base - h * 0.34} ${-half * 0.24},${base - h * 0.52} 0,${base - h * 0.66} C${half * 0.24},${base - h * 0.52} ${half * 0.54},${base - h * 0.34} ${half * 0.55},${base} Z`}
        fill="none"
        stroke={GOLD}
        strokeWidth={0.9}
        opacity={0.75}
      />
      <circle cy={base - h * 0.17} r={2.6} fill={GOLD} opacity={0.9} />
      {[-1, 1].map((side) => (
        <path
          key={side}
          d={`M${half * side},${base} C${half * 1.18 * side},${base - h * 0.22} ${half * 1.5 * side},${base - h * 0.16} ${half * 1.4 * side},${base - h * 0.04} C${half * 1.34 * side},${base + 2} ${half * 1.2 * side},${base - h * 0.02} ${half * 1.22 * side},${base - h * 0.1}`}
          fill="none"
          stroke={GOLD}
          strokeWidth={0.9}
          opacity={0.6}
        />
      ))}
    </g>
  );
}

export default function ThaiPattern({ variant = "full" }: { variant?: "full" | "soft" }) {
  const full = variant === "full";

  return (
    <div className="thai-bg" aria-hidden="true">
      <svg width="100%" height="100%" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="thai-gold" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor={GOLD} stopOpacity={0.3} />
            <stop offset="1" stopColor={GOLD} stopOpacity={0.04} />
          </linearGradient>

          {/* ประจำยาม */}
          <g id="thai-prajam">
            <path
              d="M0,-30 C6,-16 16,-6 30,0 C16,6 6,16 0,30 C-6,16 -16,6 -30,0 C-16,-6 -6,-16 0,-30 Z"
              fill="none"
              stroke={GOLD}
              strokeWidth={1.5}
            />
            <path
              d="M0,-17 C4,-9 6,-5 11,-3 C6,-1 3,2 0,7 C-3,2 -6,-1 -11,-3 C-6,-5 -4,-9 0,-17 Z"
              fill={GOLD}
              fillOpacity={0.45}
            />
            <path
              d="M0,16 C3,10 6,7 11,5 C6,3 3,0 0,-5 C-3,0 -6,3 -11,5 C-6,7 -3,10 0,16 Z"
              fill={GOLD}
              fillOpacity={0.28}
            />
            <circle r={2.8} fill={GOLD} />
          </g>

          {/* กนก */}
          <g id="thai-kanok">
            <path
              d="M0,0 C30,-6 56,-26 68,-64 C70,-40 58,-16 36,-4 C52,-6 62,-14 70,-26 C62,-6 44,6 20,8 C12,8 4,5 0,0 Z"
              fill="url(#thai-gold)"
              stroke={GOLD}
              strokeWidth={1.3}
            />
            <path d="M10,-4 C30,-10 48,-26 57,-48" fill="none" stroke={GOLD} strokeWidth={0.9} opacity={0.7} />
            <path d="M24,-2 C38,-8 48,-18 54,-30" fill="none" stroke={GOLD} strokeWidth={0.8} opacity={0.5} />
            <circle cx={8} cy={-2} r={2.2} fill={GOLD} opacity={0.8} />
          </g>

          <pattern id="thai-tile" width="150" height="150" patternUnits="userSpaceOnUse">
            <use href="#thai-prajam" x="75" y="75" />
            <use href="#thai-prajam" x="0" y="0" />
            <use href="#thai-prajam" x="150" y="0" />
            <use href="#thai-prajam" x="0" y="150" />
            <use href="#thai-prajam" x="150" y="150" />
            <g stroke={GOLD} strokeWidth={1} fill="none" opacity={0.55}>
              <path d="M34,40 C50,50 58,58 66,66" />
              <path d="M116,40 C100,50 92,58 84,66" />
              <path d="M34,110 C50,100 58,92 66,84" />
              <path d="M116,110 C100,100 92,92 84,84" />
            </g>
          </pattern>

          <linearGradient id="thai-fade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity={0.9} />
            <stop offset="45%" stopColor="#fff" stopOpacity={0.35} />
            <stop offset="78%" stopColor="#fff" stopOpacity={0.16} />
            <stop offset="100%" stopColor="#fff" stopOpacity={full ? 0.5 : 0.2} />
          </linearGradient>
          <mask id="thai-mask">
            <rect width="1600" height="900" fill="url(#thai-fade)" />
          </mask>
        </defs>

        <g mask="url(#thai-mask)">
          <rect width="1600" height="900" fill="url(#thai-tile)" opacity={full ? 0.22 : 0.12} />
        </g>

        <g opacity={full ? 0.5 : 0.28}>
          <g transform="translate(96,236) scale(1.25)">
            <use href="#thai-kanok" />
          </g>
          <g transform="translate(1504,236) scale(-1.25,1.25)">
            <use href="#thai-kanok" />
          </g>
        </g>

        {full && (
          <g transform="translate(0,772)" opacity={0.9}>
            {Array.from({ length: SPIRES }, (_, i) => (
              <Spire key={i} x={i * SPIRE_W + SPIRE_W / 2} base={92} w={SPIRE_W * 0.78} h={80} />
            ))}
            <path d="M0,92 H1600" stroke={GOLD} strokeWidth={1.2} opacity={0.55} />
            <path d="M0,99 H1600" stroke={GOLD} strokeWidth={1} opacity={0.25} />
            <rect y="103" width="1600" height="25" fill={GOLD} opacity={0.05} />
          </g>
        )}
      </svg>
    </div>
  );
}
