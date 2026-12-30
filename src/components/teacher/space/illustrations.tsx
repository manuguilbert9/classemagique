// Petits dessins géométriques propres aux deux actions de l’accueil.
export function LessonArt() {
  return (
    <svg viewBox="0 0 170 150" fill="none" aria-hidden="true" focusable="false">
      <circle cx="87" cy="79" r="63" fill="#CBD8FF" />
      <g
        transform="rotate(-9 83 80)"
        stroke="#213D82"
        strokeWidth="2.7"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <path
          d="M22 51 Q49 43 84 58 Q111 42 150 51 L150 124 Q117 115 87 130 Q55 115 22 124 Z"
          fill="#748EEE"
        />
        <path
          d="M28 49 Q59 40 85 52 Q109 38 144 47 L144 114 Q115 107 85 121 Q61 108 28 116 Z"
          fill="#F6FAFF"
        />
        <path d="M32 41 Q60 37 85 52 L85 121 Q60 103 32 107 Z" fill="#fff" />
        <path d="M85 52 Q112 36 139 40 L139 106 Q110 104 85 121 Z" fill="#F3F7FF" />
        <path
          d="M47 58 L70 65 M46 71 L70 78 M46 84 L61 88 M99 68 L124 63 M99 82 L116 78"
          stroke="#92ABE7"
          strokeWidth="4"
        />
        <path d="M107 110 V129 L114 123 L121 127 V107" fill="#F88D69" />
      </g>
      <g transform="rotate(32 123 49)" stroke="#203C78" strokeWidth="2.6" strokeLinejoin="round">
        <path d="M116 14 Q116 10 121 10 H128 Q133 10 133 15 V77 L124 94 L116 77 Z" fill="#FFE09B" />
        <path d="M116 25 H133 V77 H116Z" fill="#FFB937" />
        <path d="M116 24 V15 Q116 10 121 10 H128 Q133 10 133 15 V24Z" fill="#FF9887" />
        <path d="M124 27 V76 M120 87 H128 L124 94Z" fill="#22376B" />
      </g>
      <path
        d="M39 10 L42 21 L52 24 L42 27 L39 38 L36 27 L25 24 L36 21 Z"
        fill="#FFCC64"
        stroke="#213D82"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M9 96 H19 M14 91 V101 M145 119V133 M138 126H152"
        stroke="#425FBB"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
export function HomeworkArt() {
  return (
    <svg viewBox="0 0 170 150" fill="none" aria-hidden="true" focusable="false">
      <circle cx="83" cy="78" r="63" fill="#BCE9D6" />
      <g
        transform="rotate(8 80 77)"
        stroke="#155B52"
        strokeWidth="2.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="38" y="23" width="87" height="111" rx="8" fill="#5AC6A1" />
        <rect x="45" y="31" width="73" height="95" rx="4" fill="white" />
        <path
          d="M62 36 V26 Q62 21 68 21 H74 A8 8 0 0 1 90 21 H96 Q102 21 102 26 V36Z"
          fill="#FFD478"
        />
        <path d="M56 54 L60 58 L68 48 M56 74 L60 78 L68 68 M56 94 L60 98 L68 88" strokeWidth="4" />
        <path d="M79 54 H103 M79 74 H98 M79 94 H89" stroke="#91C6B9" strokeWidth="4" />
      </g>
      <circle cx="124" cy="103" r="29" fill="#FFCD63" stroke="#155B52" strokeWidth="2.7" />
      <circle cx="124" cy="103" r="22.5" fill="#FFF8E8" stroke="#155B52" strokeWidth="2.3" />
      <path d="M124 88V103L134 108" stroke="#155B52" strokeWidth="3.6" strokeLinecap="round" />
      <path
        d="M142 22 L145 33 L155 36 L145 39 L142 50 L139 39 L129 36 L139 33 Z"
        fill="#FFCE76"
        stroke="#155B52"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M17 53 H27 M22 48 V58 M12 92H26 M19 85V99"
        stroke="#268370"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}
