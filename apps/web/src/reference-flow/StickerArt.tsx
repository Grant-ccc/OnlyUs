import type { ReactNode } from 'react';

export function NavigationSticker({ section }: { section: string }) {
  const drawings: Record<string, ReactNode> = {
    日常记录: (
      <>
        <path d="M18 12h37q8 0 8 8v47H24q-9 0-9-9V21q0-9 3-9Z" fill="#d2a68e" />
        <path d="M25 14v45m0 0h38M25 59q-10 0-10 8" />
        <rect x="32" y="23" width="23" height="25" rx="5" fill="#fff4df" />
        <path d="M43 31c-10-10-17 3 0 13 17-10 10-23 0-13Z" fill="#c88980" />
        <path d="M58 65v9l-5-3-5 3v-9" fill="#b4c5ad" />
      </>
    ),
    习惯打卡: (
      <>
        <path d="M22 17h37q7 0 7 7v39q0 7-7 7H22q-7 0-7-7V24q0-7 7-7Z" fill="#c2cbae" />
        <path d="M16 32h49M27 10v15m26-15v15" strokeWidth="4" />
        <rect x="25" y="40" width="31" height="23" rx="5" fill="#fff4df" />
        <path d="m32 51 6 6 12-12" stroke="#8f9c79" strokeWidth="4" />
      </>
    ),
    备忘录: (
      <>
        <path d="M20 14h43v47L49 74H20q-5 0-5-6V20q0-6 5-6Z" fill="#ead5aa" />
        <path d="M49 74V62q0-5 5-5h9" fill="#fff4df" />
        <path d="m29 9 24 4-2 10-24-4Z" fill="#d9a08a" stroke="none" />
        <path d="M26 34h26M26 44h22M26 54h12" />
        <path d="m61 7 3 5m5 1 4-2" stroke="#b4c5ad" />
      </>
    ),
  };
  return <Sticker kind={`navigation-${section}`}>{drawings[section]}</Sticker>;
}

export function JournalVignette() {
  return (
    <svg
      viewBox="0 0 230 120"
      className="rf-journal-vignette"
      fill="none"
      stroke="#a67a65"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <ellipse cx="116" cy="100" rx="100" ry="9" fill="#e4cbb733" stroke="none" />
      <g transform="rotate(-8 70 80)">
        <path d="M25 65h84v29H25q-10 0-10-14t10-15Z" fill="#c0c8b1" />
        <path d="M25 72h84v14H25q-6 0-6-7t6-7Z" fill="#fff6e5" />
        <path d="m87 73-2 30-7-4-7 3 1-29" fill="#d4a08c" />
        <path d="M28 79h36" stroke="#e5ccb5" />
      </g>
      <path d="M118 50h40v32q0 18-20 18t-20-18Z" fill="#edd7b8" />
      <path d="M158 56q19-4 18 11t-18 13" />
      <ellipse cx="138" cy="50" rx="20" ry="5" fill="#fff5df" />
      <path d="M177 45h33v27q0 16-16 16t-17-16Z" fill="#c6ccbe" />
      <path d="M210 50q16-3 15 10t-15 12" />
      <ellipse cx="193" cy="45" rx="16" ry="4" fill="#fff5df" />
      <path d="M135 32q-7-7 0-14m58 13q-7-7 0-14" stroke="#c8a98c" />
      <path d="M161 15c-9-12-20 2 0 14 20-12 9-26 0-14Z" fill="#d4a08c" stroke="none" />
      <path d="M32 28q9-16 21-6t23-3m-35 18 4-1m-20 8 3-1" stroke="#c3b89e" strokeDasharray="2 5" />
    </svg>
  );
}

// Small journal stickers: shared round outlines, quiet fills and no font/emoji dependency.
function Sticker({ children, kind }: { children: ReactNode; kind: string }) {
  return (
    <svg
      className="rf-sticker"
      viewBox="0 0 80 80"
      fill="none"
      stroke="#8f6155"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-sticker={kind}
    >
      {children}
    </svg>
  );
}

export function ItemSticker({ id }: { id: string }) {
  const art: Record<string, ReactNode> = {
    umbrella: (
      <>
        <path d="M40 13v5M39 42v19q0 10-8 10t-8-8" />
        <path d="M12 42q3-26 28-26t28 26q-9-9-18 0-10-9-19 0-10-9-19 0Z" fill="#c88980" />
        <path d="M40 17q-13 9-9 25m9-25q13 9 10 25" stroke="#f8dfc8" />
        <path d="M21 29q5-6 11-7" stroke="#ffefda" strokeWidth="3" />
      </>
    ),
    book: (
      <>
        <path d="M20 15h40q5 0 5 5v45H23q-8 0-8-8V23q0-8 5-8Z" fill="#b4c5ad" />
        <path d="M23 16v41m0 0h42M23 57q-8 0-8 5t8 5h42" fill="#fff4df" />
        <rect x="31" y="26" width="24" height="18" rx="5" fill="#fff4df" />
        <path d="m49 58 1 14 5-3 5 3V58" fill="#c88980" />
        <path d="M36 33h14m-14 5h9" />
      </>
    ),
    camera: (
      <>
        <path d="M15 27q-3-17 12-17" stroke="#b3b5ab" />
        <path d="m28 26 4-9h18l5 9" fill="#c2b3c5" />
        <rect x="10" y="25" width="60" height="41" rx="11" fill="#b4c2c4" />
        <path d="M11 40h58" stroke="#fff4df" strokeWidth="4" />
        <circle cx="40" cy="46" r="15" fill="#fff4df" />
        <circle cx="40" cy="46" r="10" fill="#a3b4bc" />
        <path d="M35 42q2-4 6-3" stroke="#fff4df" strokeWidth="3" />
        <rect x="56" y="31" width="8" height="5" rx="2" fill="#fff4df" />
      </>
    ),
    pen: (
      <>
        <g transform="rotate(-35 40 40)">
          <path d="M32 17q0-7 8-7t8 7v35H32Z" fill="#b87670" />
          <path d="M32 50h16l-8 20-8-20Z" fill="#ebcc91" />
          <path d="M40 56v10" />
          <path d="M31 25h18M35 16v20" stroke="#ffe7b6" strokeWidth="3" />
          <path d="M48 18h6v20" stroke="#c9a478" />
        </g>
      </>
    ),
    earphones: (
      <>
        <rect x="14" y="34" width="52" height="35" rx="12" fill="#c0c7d1" />
        <path d="M15 46h50m-30 7h10" />
        <path d="M21 11q-8 0-8 9t9 9h3v12q0 4 5 4t5-4V22q0-11-14-11Z" fill="#fff4df" />
        <path d="M59 11q8 0 8 9t-9 9h-3v12q0 4-5 4t-5-4V22q0-11 14-11Z" fill="#fff4df" />
        <path d="M21 18v5m38-5v5" stroke="#b2bcc6" strokeWidth="3" />
        <path d="M35 59q5-6 10 0-5 7-10 0Z" fill="#c88980" />
      </>
    ),
    bag: (
      <>
        <path d="M28 26v-5q0-14 12-14t12 14v5" stroke="#8a9b7e" strokeWidth="5" />
        <path d="M20 24q-6 0-7 7l-3 33q0 7 8 7h44q8 0 8-7l-3-33q-1-7-7-7Z" fill="#c6d0af" />
        <path d="M25 27v12m30-12v12" />
        <path d="M27 49q12-9 26 0v13H27Z" fill="#fff0d8" />
        <path d="M40 47v13m-5-7h10" stroke="#c88980" />
      </>
    ),
    wipes: (
      <>
        <path d="m15 31 4-8h43l5 8v32q0 6-7 6H20q-7 0-7-6Z" fill="#e0b7ac" />
        <path d="M14 39h53M19 59v4m43-4v4" stroke="#fff0dc" strokeWidth="3" />
        <rect x="24" y="29" width="33" height="20" rx="8" fill="#fff4df" />
        <path d="M34 34q-5-9 0-16l6 4 8-7q6 11-2 19" fill="#fffaf0" />
        <path d="M34 39h14" />
      </>
    ),
    scarf: (
      <>
        <path d="M25 28q-12 6-9 20l5 24 17-5-4-23" fill="#c88e81" />
        <path d="m43 34-4 25 17 5 7-27" fill="#b67770" />
        <path d="M22 14q-10 8 0 24 17 15 39 1 9-10 1-24-19 10-40-1Z" fill="#dbb0a0" />
        <path d="M23 23q18 10 37 0M22 64l14-4m7-8 14 4" stroke="#fff0db" strokeWidth="3" />
        <path d="m22 71 1 4m5-5 1 4m5-6 1 4m9-11-1 5m6-4-1 5m6-3-1 5" />
      </>
    ),
  };
  return <Sticker kind={`item-${id}`}>{art[id]}</Sticker>;
}

export function ReactionSticker({ name }: { name: string }) {
  const heart = <path d="M40 29C23 7 5 31 22 48l18 17 18-17C75 31 57 7 40 29Z" fill="#d69a8b" />;
  const art: Record<string, ReactNode> = {
    比心: (
      <>
        {heart}
        <path d="m30 39 6 5m14-5-6 5" />
        <path d="M36 50q4 4 8 0" />
        <path d="m12 18-4-4m56 3 5-4" stroke="#d5b16c" strokeWidth="3" />
      </>
    ),
    赞: (
      <>
        <path
          d="M29 38q11-10 10-23 9-6 11 6l-2 12h12q10 0 8 10l-5 19q-1 6-8 6H32Z"
          fill="#edce94"
        />
        <rect x="16" y="36" width="15" height="33" rx="5" fill="#bf9883" />
        <path d="m21 43 4-1" stroke="#fff4df" strokeWidth="3" />
        <path d="m60 15 3-6m4 15 6-2" stroke="#d69a8b" />
      </>
    ),
    击掌: (
      <>
        <path
          d="M29 65 17 50q-5-8-1-10t10 9l-3-24q0-7 5-5l5 18-1-24q1-6 5-3l4 26 2-21q2-6 6-2l-1 23 5-14q4-5 6 0l-4 27q-2 14-12 16Z"
          fill="#edce94"
        />
        <path d="m59 11 4-5m0 17 7-2M12 24l-5-3" stroke="#c88e81" strokeWidth="3" />
        <path d="M27 67h20" stroke="#b38c72" strokeWidth="5" />
      </>
    ),
    加油: (
      <>
        <path
          d="M26 56q-13-11-8-22 5-12 17-5l1-13q5-8 10 0l2 14q15-6 18 5 4 11-8 22Z"
          fill="#c2cbae"
        />
        <path d="M26 57h31v11H26Z" fill="#b6c3c1" />
        <path d="m26 15-4-7m34 9 5-6M11 41H5" stroke="#d6af72" strokeWidth="3" />
        <path d="M35 41q5 6 10 0" />
      </>
    ),
    NICE: (
      <>
        <path d="M14 21q0-6 8-6h36q8 0 8 8v31q0 7-8 7H34l-12 9 2-9h-2q-8 0-8-8Z" fill="#c2cbae" />
        <path d="m27 35 9 9 17-18" stroke="#fff4df" strokeWidth="6" />
        <path d="M34 53h15" stroke="#8d9c80" />
        <circle cx="9" cy="15" r="3" fill="#d9ac77" stroke="none" />
        <circle cx="70" cy="62" r="3" fill="#d69a8b" stroke="none" />
      </>
    ),
    WOW: (
      <>
        <path d="M24 15q16-8 32 0 17 8 12 28-3 22-28 26Q15 65 12 43 7 23 24 15Z" fill="#edce94" />
        <ellipse cx="28" cy="34" rx="3" ry="5" fill="#8f6155" stroke="none" />
        <ellipse cx="52" cy="34" rx="3" ry="5" fill="#8f6155" stroke="none" />
        <ellipse cx="40" cy="51" rx="7" ry="8" fill="#fff4df" />
        <path d="m7 16-3-6m69 6 3-6" stroke="#c88e81" strokeWidth="3" />
      </>
    ),
    抱抱: (
      <>
        {heart}
        <path d="M13 43q11 2 21 13-3 8-12 0L12 49m55-6Q56 45 46 56q3 8 12 0l10-7" fill="#edce94" />
        <path d="M31 35v3m18-3v3m-14 6q5 5 10 0" />
      </>
    ),
  };
  return <Sticker kind={`reaction-${name}`}>{art[name]}</Sticker>;
}
