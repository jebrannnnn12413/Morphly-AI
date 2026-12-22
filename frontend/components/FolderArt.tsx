import { useId } from "react";

export function FolderArt() {
  const dots = useId();
  return (
    <svg
      className="folderArt"
      aria-hidden="true"
      viewBox="0 0 336 184"
      fill="none"
      stroke="#24221e"
      strokeWidth="3.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <defs>
        <pattern id={dots} width="4" height="4" patternUnits="userSpaceOnUse">
          <circle
            cx="1"
            cy="1"
            r=".9"
            fill="#30261a"
            opacity=".32"
            stroke="none"
          />
        </pattern>
      </defs>
      <ellipse
        cx="167"
        cy="169"
        rx="92"
        ry="7"
        fill="#332405"
        opacity=".12"
        stroke="none"
      />
      <path
        d="M58 116C-26 83 65 42 53 77c-9 23-51-37 48-35M258 132c40 0 66-34 42-34-18 0 3 34 28 22"
        stroke="#856634"
        strokeWidth="1.5"
        strokeDasharray="4 5"
      />
      <g className="folderSparks">
        <path
          d="M44 20Q44 35 30 36q14 2 14 16 2-14 15-16-13-1-15-16Z"
          strokeWidth="2.5"
          fill="#ffda46"
        />
        <path
          d="M282 26q1 15-13 17 14 2 13 16 2-14 15-16-13-2-15-17Z"
          strokeWidth="2.5"
          fill="#b4a2ff"
        />
        <path
          d="M62 123q1 12-10 13 11 2 10 13 2-11 12-13-10 0-12-13Z"
          strokeWidth="2.3"
          fill="#9be3bf"
        />
        <path d="M108 16 100 6m-2 17-13-3m185 57 11-6m-9 14 11 2" />
        <circle cx="309" cy="68" r="3.8" fill="#ff8580" strokeWidth="2" />
        <circle cx="258" cy="146" r="3.3" fill="#ffd553" strokeWidth="2" />
      </g>
      <g transform="rotate(-5 165 121)">
        <path
          d="M87 146 77 66q-2-10 8-10h44l14 12h87q10 0 10 12l-4 68q-1 13-13 13H99q-11 0-12-15Z"
          fill="#26211D"
          transform="translate(3 4)"
        />
        <path
          d="M87 146 77 66q-2-10 8-10h44l14 12h87q10 0 10 12l-4 68q-1 13-13 13H99q-11 0-12-15Z"
          fill="#ffb52f"
        />
        <g className="docs">
          <g transform="rotate(-16 142 100)">
            <path fill="#fffbf2" d="M98 115V37q0-5 5-5h40l15 15v65Z" />
            <path fill="#efddc2" d="M143 32v15h15" />
            <rect
              x="90"
              y="50"
              width="52"
              height="25"
              fill="#ff817c"
              rx="4"
              strokeWidth="2.6"
            />
            <g strokeWidth="2.8">
              <path d="M100 68V57h5q6 0 3 5-1 1-8 1m14-6h3a5.5 5.5 0 0 1 0 11h-3Zm15 11V57h7m-7 5.5h5M109 83h31m-30 8h28" />
            </g>
          </g>
          <g transform="rotate(8 177 67)">
            <path d="M144 110V17q0-6 6-6h56q6 0 6 6v93Z" fill="#fffdf6" />
            <rect
              x="153"
              y="20"
              width="50"
              height="42"
              rx="3"
              fill="#90c5ff"
              strokeWidth="2.4"
            />
            <circle cx="165" cy="31" r="5" fill="#ffdd4c" strokeWidth="1.8" />
            <path
              fill="#92dbac"
              d="m153 51 15-12 9 9 12-17 14 17v12l-2 2h-46l-2-2Z"
              strokeWidth="2.2"
            />
            <path d="m177 48 5 5m-26 19h36m-36 8h25" strokeWidth="2.3" />
          </g>
          <g transform="rotate(23 214 79)">
            <rect x="193" y="40" width="57" height="68" rx="6" fill="#b6a2f7" />
            <path d="M204 50h12m-12 8h34m-34 9h27m-27 9h33" strokeWidth="3" />
          </g>
        </g>
        <path
          d="m87 147 3-54q1-10 11-10h51q5 0 9 4l7 6q4 3 10 3h64q10 0 8 10l-11 44q-2 12-15 12H101q-15 0-14-15Z"
          fill="#30281f"
          transform="translate(2 3)"
        />
        <path
          d="m87 147 3-54q1-10 11-10h51q5 0 9 4l7 6q4 3 10 3h64q10 0 8 10l-11 44q-2 12-15 12H101q-15 0-14-15Z"
          fill="#ffda53"
        />
        <path
          d="M88 140q4 15 31 15h84q26 0 34-26l10-24-10 45q-3 10-13 10H101q-14 0-13-13Z"
          fill="#f5b535"
          stroke="none"
        />
        <path
          d="m197 160 48-47-9 41q-5 6-14 6Z"
          fill={"url(#" + dots + ")"}
          stroke="none"
        />
        <path d="m97 104 1-9q0-4 5-4h32" stroke="#fff4b0" strokeWidth="4" />
        <g fill="#252321" stroke="none" className="eyes">
          <ellipse cx="143" cy="121" rx="4.7" ry="7.8" />
          <ellipse cx="185" cy="121" rx="4.7" ry="7.8" />
        </g>
        <path d="M154 130q10 14 20 0" strokeWidth="3.7" />
        <g stroke="none" fill="#ff9960">
          <ellipse cx="131" cy="131" rx="8" ry="4.5" />
          <ellipse cx="196" cy="131" rx="8" ry="4.5" />
        </g>
      </g>
    </svg>
  );
}

export function GameIcon() {
  return (
    <svg
      width="25"
      height="26"
      viewBox="0 0 28 30"
      stroke="#211f1b"
      strokeWidth="1.9"
      strokeLinejoin="round"
      aria-hidden
    >
      <path fill="#ffd34f" d="m14 1.5 12 6v14l-12 7-12-7v-14Z" />
      <path fill="#ff8d80" d="m2 7.5 12 6v15l-12-7Z" />
      <path fill="#95bfff" d="m14 13.5 12-6v14l-12 7Z" />
      <path
        d="m8 4.5 12 6V25m-12 0V10.5l12-6M2 14.5 14 21l12-6.5"
        fill="none"
        strokeWidth="1.6"
      />
    </svg>
  );
}
