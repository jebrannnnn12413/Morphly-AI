export function Brand({ home }: { home: () => void }) {
  return (
    <button className="brand" onClick={home}>
      <img src="/mark.svg" width="38" height="35" alt="" />
      Morphly <span>AI</span>
    </button>
  );
}
const paints: Record<string, string[]> = {
  pdf: ["#ff7166", "#ea343b"],
  docx: ["#63adff", "#2867ef"],
  xlsx: ["#39d5a5", "#089560"],
  pptx: ["#ffb068", "#f46a30"],
  jpg: ["#ae90ff", "#855ae8"],
};
export function Paper({
  format,
  mini = false,
}: {
  format: string;
  mini?: boolean;
}) {
  const [first, last] = paints[format] || paints.jpg;
  const key = format + (mini ? "sm" : "lg");
  return (
    <svg viewBox="0 0 108 130" width={mini ? 42 : 110} aria-hidden="true">
      <defs>
        <linearGradient id={key} x1="0" y1="0" x2=".85" y2="1">
          <stop stopColor={first} />
          <stop offset="1" stopColor={last} />
        </linearGradient>
        <linearGradient id={key + "paper"} x1=".1" y1="0" x2=".85" y2="1">
          <stop stopColor="white" />
          <stop offset=".64" stopColor="#fcfcff" />
          <stop offset="1" stopColor="#e9e9f6" />
        </linearGradient>
        <linearGradient id={key + "fold"} x1=".9" y1="0" x2=".25" y2="1">
          <stop stopColor="white" />
          <stop offset=".9" stopColor="#dbdded" />
        </linearGradient>
      </defs>
      {[5, 3, 0].map((d) => (
        <path
          key={d}
          transform={"translate(" + d / 2 + " " + d + ")"}
          fill={d ? "#dcdceb" : "url(#" + key + "paper)"}
          stroke={d ? "#d1d0e6" : "white"}
          strokeWidth="1.5"
          d="M15 16Q15 5 26 5H69L98 34V109Q98 120 87 120H26Q15 120 15 109Z"
        />
      ))}
      <path
        d="M68 5L98 34H78Q68 34 68 24Z"
        fill={"url(#" + key + "fold)"}
        style={{ filter: "drop-shadow(-2px 3px 2px #37367421)" }}
      />
      <g
        stroke={"url(#" + key + ")"}
        fill="none"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {format === "pdf" ? (
          <path d="M37 74C49 74 70 23 55 28C45 31 68 74 78 64C87 54 34 57 34 71Q34 75 37 74" />
        ) : format === "xlsx" ? (
          <>
            <rect x="36" y="35" width="41" height="35" rx="3" />
            <path d="M36 46H77M36 58H77M50 35V70M64 35V70" />
          </>
        ) : format === "pptx" ? (
          <>
            <path d="M54 34A19 19 0 1 0 73 53H54Z" fill={first} />
            <path d="M62 28V45H79Q76 31 62 28Z" />
          </>
        ) : format === "jpg" ? (
          <path d="M35 65L47 48L57 59L70 43L82 65ZM43 35h1" />
        ) : (
          <path d="M34 36H58M34 47H78M34 58H78M34 69H65" strokeWidth="5" />
        )}
      </g>
      <g style={{ filter: "drop-shadow(0 4px 3px " + last + "45)" }}>
        <rect
          x="3"
          y="81"
          width="76"
          height="30"
          rx="7"
          fill={"url(#" + key + ")"}
        />
        <text
          x="41"
          y="102"
          textAnchor="middle"
          fontWeight="800"
          fill="white"
          fontSize="18"
          letterSpacing=".8"
        >
          {format.toUpperCase().slice(0, 4)}
        </text>
      </g>
    </svg>
  );
}
