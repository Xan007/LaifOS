import type { AlbumData, Page } from './Album';
import { Jar } from './Jar';
import { papers } from './history';


export function ClassicRoom({ data, open }: { data: AlbumData; open: (page: Page) => void }) {
  const count = papers(data.tasks.list).length;
  const plans = data.plans;
  const photo = plans.find((p) => p.keepsake?.after)?.keepsake?.after;
  return (
    <div className="desk">
      <svg viewBox="0 0 460 365" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round">
        <path fill="#f4e8d2" d="M0 0H460V365H0Z" />
        <path fill="#ecd9b6" d="M0 274L460 28V365H0Z" opacity=".46" />
        <path fill="#fffae9" d="M0 0H120L0 186ZM138 0H222L0 303V214Z" opacity=".65" />
        <path fill="#dfb88d" d="M0 283H460V365H0Z" />
        <path stroke="#ac7f5f" strokeWidth="2" d="M0 284H460 M0 327H460 M156 327L143 365M334 284L345 327" />
        <g stroke="#795e48" strokeWidth="2.4">
          <rect x="32" y="28" width="222" height="140" rx="7" fill="#c69972" />
          <rect x="39" y="35" width="208" height="126" rx="3" fill="#e1ba89" />
          <path d="M53 64Q146 83 231 52" fill="none" />
          {[0, 1, 2].map((i) => (
            <g
              key={i}
              transform={'translate(' + (53 + i * 62) + ' ' + [63, 79, 59][i] + ') rotate(' + [-6, 7, -5][i] + ')'}
            >
              <rect width="55" height="68" rx="1" fill={['#fff9e6', '#dce3b2', '#f7ceac'][i]} />
              {i === 0 && photo ? (
                <image href={photo} x="3" y="4" width="49" height="50" preserveAspectRatio="xMidYMid slice" />
              ) : i > 0 && plans[i - 1] ? (
                <g stroke="none" fill="#503e35" fontFamily="Patrick Hand" fontSize="11">
                  {(plans[i - 1].title.match(/.{1,9}(?:\s|$)|.{1,9}/gu) ?? []).slice(0, 3).map((line, n) => (
                    <text key={n} x="5" y={21 + n * 13}>
                      {line}
                    </text>
                  ))}
                  <path d="M33 54l4 4 9-10" fill="none" stroke="#638061" strokeWidth="2" />
                </g>
              ) : i === 0 ? (
                <g>
                  <path fill="#accad1" stroke="none" d="M5 6H50V54H5Z" />
                  <circle cx="35" cy="22" r="8" fill="#ffe299" stroke="none" />
                  <path fill="#779985" stroke="none" d="M5 48L22 24L32 39L41 32L50 48V54H5Z" />
                </g>
              ) : (
                <path strokeWidth="2" opacity=".65" d="M10 19H42M10 30H33M10 41H39M10 51H24" />
              )}
              <circle cx="26" cy="3" r="4" fill="#b45746" />
            </g>
          ))}
          <ellipse cx="354" cy="299" rx="78" ry="8" fill="#966f50" opacity=".22" stroke="none" />
          <path d="M349 259Q364 189 341 134L356 156L378 101L364 171L397 150L365 187L367 261Z" fill="#977051" />
          {[
            [322, 133, 36],
            [384, 126, 44],
            [350, 94, 49],
            [400, 92, 31],
            [312, 95, 31],
            [361, 139, 34],
            [332, 70, 27],
          ].map(([cx, cy, r], i) => (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={r}
              fill={['#799774', '#73936d', '#91ad7c', '#96af77', '#a1b77c', '#89a475', '#aec184'][i]}
              stroke="none"
            />
          ))}
          {Array.from({ length: Math.min(36, 6 + data.leaves) }, (_, i) => (
            <ellipse
              key={i}
              cx="0"
              cy="0"
              rx="4"
              ry="9"
              transform={
                'translate(' +
                (353 + Math.sin(i * 17) * 58) +
                ' ' +
                (105 + Math.cos(i * 6.71) * 41) +
                ') rotate(' +
                i * 107 +
                ')'
              }
              fill={['#c9d694', '#537a60', '#f8d385'][i % 3]}
              stroke="none"
            />
          ))}
          <path fill="#c97f61" d="M317 234H399L390 295Q359 301 327 295Z" />
          <rect x="312" y="224" width="92" height="17" rx="4" fill="#e29b76" />
          <path d="M330 261Q357 272 390 261" stroke="#f6d9ad" strokeWidth="4" fill="none" />
          <g transform="translate(142 270) rotate(-9)">
            <rect width="124" height="40" rx="4" fill="#7a918b" />
            <rect x="6" y="6" width="116" height="28" rx="3" fill="#fff1ce" />
            <path d="M14 15H119M15 23H118" strokeWidth="1" />
            <path d="M89 19V51L98 45L105 51V19" fill="#b46049" />
          </g>
          <g transform="translate(158 197) rotate(5)">
            <rect width="98" height="66" rx="6" fill="#a4b6c7" />
            <path d="M15 2V64M40 33H75M41 25V41M47 22V44M69 22V44M75 25V41" strokeWidth="4" />
          </g>
        </g>
      </svg>
      <button className="desk-board" onClick={() => open('plans')}>
        <span>Álbum</span>
      </button>
      <button className="desk-tree" onClick={() => data.visit('trees')}>
        <span>Hábitos</span>
      </button>
      <button className="desk-jar" onClick={() => open('jar')}>
        <Jar count={count} />
        <span>Papelitos</span>
      </button>
      <button className="desk-moves" onClick={() => data.visit('moves')}>
        <span>Entreno</span>
      </button>
      <button className="desk-journal" onClick={() => open('journal')}>
        <span>Diario</span>
      </button>
    </div>
  );
}
