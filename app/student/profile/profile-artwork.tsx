'use client'

import Image from 'next/image'
import { useId, useState } from 'react'
import { animatedBanners, animatedFrames } from '@/lib/student-cosmetics'

function initialsOf(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase()
}

function ProfileFace({ name, source, alt }: { name: string; source: string | null; alt: string }) {
  const [failed, setFailed] = useState(false)
  return <span className="profile-avatar-face">
    {source && !failed ? <Image unoptimized src={source} alt={alt} width={144} height={144} onError={() => setFailed(true)} /> : <span aria-hidden="true">{initialsOf(name) || 'S'}</span>}
  </span>
}

export function ProfileFrameAvatar({ frame, name, avatarUpdatedAt, avatarSrc, alt = '', compact = false }: { frame: string; name: string; avatarUpdatedAt: string | null; avatarSrc?: string | null; alt?: string; compact?: boolean }) {
  const instance = useId().replace(/:/g, '')
  const animatedFrame = animatedFrames.some(item => item.id === frame)
  const source = avatarSrc === undefined ? avatarUpdatedAt && `/api/student/avatar?v=${encodeURIComponent(avatarUpdatedAt)}` : avatarSrc
  const petalGradient = `marigold-petal-${instance}`
  const petals = [-150, -120, -90, -60, -30, 30, 60, 90, 120, 150]
  return <span className={`profile-avatar-bezel${compact ? ' profile-avatar-bezel-compact' : ''}`} data-frame={frame}>
    <svg className="profile-frame-ornament" viewBox="0 0 160 160" aria-hidden="true" focusable="false">
      {frame === 'frame-slate' && <>
        <circle cx="80" cy="80" r="68" fill="none" stroke="#9caec4" strokeWidth="5" />
        <circle cx="80" cy="80" r="62" fill="none" stroke="#182333" strokeWidth="3" />
        <circle cx="80" cy="80" r="58" fill="none" stroke="#d3deea" strokeWidth="1.5" />
        <path d="M34 47 A 57 57 0 0 1 67 24" fill="none" stroke="#f2f7ff" strokeWidth="3" strokeLinecap="round" opacity=".9" />
      </>}
      {frame === 'frame-forest' && <>
        <circle cx="80" cy="80" r="68" fill="none" stroke="#173f34" strokeWidth="10" />
        <circle cx="80" cy="80" r="68" fill="none" stroke="#55a779" strokeWidth="5" />
        <circle cx="80" cy="80" r="61" fill="none" stroke="#d5ca83" strokeWidth="1.25" opacity=".85" />
        <path className="fern-stem fern-stem-left" d="M20 119 C 34 104, 38 82, 58 59" fill="none" stroke="#d8d39a" strokeWidth="1.6" />
        <path className="fern-stem fern-stem-right" d="M140 41 C 126 56, 122 78, 102 101" fill="none" stroke="#d8d39a" strokeWidth="1.6" />
        <g className="fern-leaflets" fill="#72b77d" stroke="#dce5a9" strokeWidth=".8">
          <path d="M27 106 Q22 96 17 94 Q20 104 27 106 M31 99 Q26 88 21 86 Q24 96 31 99 M35 91 Q31 80 26 78 Q28 88 35 91 M40 82 Q36 72 31 70 Q33 79 40 82 M46 73 Q43 63 38 61 Q39 70 46 73 M52 65 Q49 55 45 53 Q46 61 52 65" />
          <path d="M31 101 Q40 98 43 93 Q34 94 31 101 M36 92 Q45 89 48 84 Q39 85 36 92 M41 83 Q50 80 53 75 Q44 76 41 83 M47 74 Q56 71 59 66 Q50 67 47 74 M52 66 Q61 63 64 58 Q55 59 52 66" />
          <path d="M133 54 Q138 64 143 66 Q140 56 133 54 M129 61 Q134 72 139 74 Q136 64 129 61 M125 69 Q129 80 134 82 Q132 72 125 69 M120 78 Q124 88 129 90 Q127 81 120 78 M114 87 Q117 97 122 99 Q121 90 114 87 M108 95 Q111 105 115 107 Q114 99 108 95" />
          <path d="M129 59 Q120 62 117 67 Q126 66 129 59 M124 68 Q115 71 112 76 Q121 75 124 68 M119 77 Q110 80 107 85 Q116 84 119 77 M113 86 Q104 89 101 94 Q110 93 113 86 M108 95 Q99 98 96 103 Q105 102 108 95" />
        </g>
        <circle cx="25" cy="119" r="3" fill="#e4c67b" />
        <circle cx="135" cy="41" r="3" fill="#e4c67b" />
      </>}
      {frame === 'frame-marigold' && <>
        <circle cx="80" cy="80" r="69" fill="none" stroke="#774a18" strokeWidth="11" />
        <circle cx="80" cy="80" r="69" fill="none" stroke="#e2a83b" strokeWidth="5" />
        <circle cx="80" cy="80" r="62" fill="none" stroke="#fff0b7" strokeWidth="1.5" />
        <g className="marigold-petals">
          {petals.map(angle => <g key={angle} transform={`rotate(${angle} 80 80)`}>
            <ellipse cx="80" cy="16" rx="7.2" ry="15" fill={`url(#${petalGradient})`} stroke="#ffe6a0" strokeWidth="1" />
            <path d="M80 5 Q82 14 80 27" fill="none" stroke="#fff3c6" strokeWidth=".9" opacity=".8" />
          </g>)}
        </g>
        <defs><linearGradient id={petalGradient} x1="0" x2="1" y1="0" y2="1"><stop stopColor="#fff0b0" /><stop offset=".5" stopColor="#d18e27" /><stop offset="1" stopColor="#f5c956" /></linearGradient></defs>
      </>}
      {frame === 'frame-gold' && <>
        <circle cx="80" cy="80" r="73" fill="none" stroke="#513719" strokeWidth="1.5" />
        <circle cx="80" cy="80" r="69" fill="none" stroke="#f4d887" strokeWidth="3" />
        <circle cx="80" cy="80" r="64" fill="none" stroke="#8e6728" strokeWidth="2" />
        <circle cx="80" cy="80" r="59" fill="none" stroke="#fff0bc" strokeWidth="1.5" />
        <g className="gold-sunburst" stroke="#e2c06a" strokeWidth="1.6" strokeLinecap="round">
          {Array.from({ length: 16 }, (_, index) => <path key={index} d="M80 2 V10" transform={`rotate(${index * 22.5} 80 80)`} />)}
        </g>
        <path d="M45 119 C53 134 65 141 78 143 M115 119 C107 134 95 141 82 143" fill="none" stroke="#e8cb7a" strokeWidth="2" />
        <g className="gold-laurel" fill="#d6b45e" stroke="#fff0bd" strokeWidth=".6">
          <path d="M49 124 Q39 117 37 109 Q47 112 49 124 M56 132 Q45 128 42 120 Q52 121 56 132 M66 138 Q55 137 50 130 Q61 128 66 138 M111 124 Q121 117 123 109 Q113 112 111 124 M104 132 Q115 128 118 120 Q108 121 104 132 M94 138 Q105 137 110 130 Q99 128 94 138" />
        </g>
        <g className="gold-motes" fill="#fff4c8">
          <path d="M27 39 l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" />
          <path d="M132 51 l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z" />
          <circle cx="30" cy="89" r="2" /><circle cx="131" cy="98" r="2" />
        </g>
      </>}
    </svg>
    {animatedFrame && <span className="new-frame-ring" aria-hidden="true" />}
    <ProfileFace key={source ?? 'initials'} name={name} source={source} alt={alt} />
    {frame === 'frame-gold' && <span className="frame-gold-aura" aria-hidden="true"><i /><i /><i /><i /><i /></span>}
  </span>
}

export function BannerScene({ id, featured = false }: { id: string; featured?: boolean }) {
  const instance = useId().replace(/:/g, '')
  const sky = `banner-sky-${instance}`
  const light = `banner-light-${instance}`
  const wood = `banner-wood-${instance}`
  const dots = `banner-dots-${instance}`
  const newBanner = animatedBanners.find(item => item.id === id)
  const stars = [[78, 35, 1.8], [143, 64, 1.2], [218, 32, 1.5], [306, 74, 1.2], [388, 38, 1.8], [492, 51, 1.1], [570, 27, 1.3], [672, 65, 1.6], [778, 34, 1.1], [889, 60, 1.5], [1010, 30, 1.1], [1123, 66, 1.5]]
  return <div className={`reward-banner-scene${featured ? ' reward-banner-scene-featured' : ''}`} data-banner={id}>
    <div className="banner-artwork" aria-hidden="true">
      {newBanner ? <div className="new-banner-art" style={{ backgroundImage: `url(${newBanner.image})` }}><i /><i /><i /></div> : <svg className="banner-illustration" viewBox="0 0 1200 300" preserveAspectRatio="xMidYMid slice" focusable="false">
        <defs>
          <linearGradient id={sky} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor={id === 'banner-sunrise' ? '#f4a07f' : id === 'banner-midnight' ? '#28345f' : id === 'banner-library' ? '#463126' : '#111d31'} />
            <stop offset=".55" stopColor={id === 'banner-sunrise' ? '#bc7186' : id === 'banner-midnight' ? '#171d3c' : id === 'banner-library' ? '#704c35' : '#1a2940'} />
            <stop offset="1" stopColor={id === 'banner-sunrise' ? '#efc486' : id === 'banner-midnight' ? '#394164' : id === 'banner-library' ? '#392a24' : '#233751'} />
          </linearGradient>
          <radialGradient id={light} cx="50%" cy="50%" r="55%">
            <stop stopColor={id === 'banner-library' ? '#ffcf80' : '#ffe1a8'} stopOpacity=".95" />
            <stop offset="1" stopColor="#ffc57c" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={wood} x1="0" y1="0" x2="1" y2="0">
            <stop stopColor="#71472f" /><stop offset=".5" stopColor="#bd8551" /><stop offset="1" stopColor="#65412f" />
          </linearGradient>
          <pattern id={dots} width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#8aa0bf" opacity=".26" /></pattern>
        </defs>
        {id === 'banner-midnight' ? <>
          <rect width="1200" height="300" fill={`url(#${sky})`} />
          <ellipse cx="870" cy="60" rx="290" ry="130" fill="#9eacff" opacity=".08" />
          <g className="banner-twinkle-stars" fill="#f8f0d7">{stars.map(([x, y, r], index) => <circle key={index} cx={x} cy={y} r={r} style={{ animationDelay: `${index * 170}ms` }} />)}</g>
          <circle cx="935" cy="78" r="37" fill={`url(#${light})`} opacity=".6" />
          <path d="M946 39 A40 40 0 1 0 970 102 A31 31 0 0 1 946 39Z" fill="#ffe9b8" />
          <path className="banner-shooting-star" d="M764 57 L815 39" stroke="#f6e9c7" strokeWidth="2" strokeLinecap="round" />
          <path d="M0 202 Q120 176 230 204 T460 196 T690 211 T930 190 T1200 205 V300 H0Z" fill="#171d36" opacity=".62" />
          <path d="M0 233 L75 187 152 233 218 201 286 238 365 196 441 239 508 214 580 242 653 192 720 238 801 203 875 242 950 188 1030 238 1101 199 1200 237 V300 H0Z" fill="#12192e" />
          <g fill="#0b1524" opacity=".8"><path d="M0 258 38 203 76 258H0 M74 259 115 193 156 259H74 M1010 260 1056 190 1102 260h-92 M1080 262 1127 196 1174 262h-94" /><path d="M0 274h1200v26H0z" /></g>
          <g className="banner-night-clouds" fill="#c3c9e3" opacity=".16"><path d="M62 159q35-25 68 0 23-27 56-8 32-18 61 9-39 12-74 6-59 14-111-7z" /><path d="M766 173q34-22 66 1 25-25 51-7 31-14 56 12-49 10-81 4-48 11-92-10z" /></g>
        </> : null}
        {id === 'banner-library' ? <>
          <rect width="1200" height="300" fill={`url(#${sky})`} />
          <path d="M0 0h1200v300H0z" fill={`url(#${light})`} opacity=".25" />
          <path d="M1010 0 1200 0 1200 218 920 218Z" fill="#ffe0a0" opacity=".12" />
          <path d="M1015 99h114l71 128H944Z" fill={`url(#${light})`} opacity=".22" />
          <rect x="0" y="35" width="1200" height="18" fill="#291d18" /><rect x="0" y="53" width="1200" height="8" fill={`url(#${wood})`} />
          <rect x="0" y="137" width="1200" height="18" fill="#291d18" /><rect x="0" y="155" width="1200" height="9" fill={`url(#${wood})`} />
          <rect x="0" y="230" width="1200" height="18" fill="#291d18" /><rect x="0" y="248" width="1200" height="11" fill={`url(#${wood})`} />
          <g stroke="#f0bd7a" strokeWidth="1" opacity=".35"><path d="M23 45h310 M400 45h225 M731 45h370 M0 148h160 M190 148h450 M690 148h430 M54 241h510 M610 241h300" /></g>
          <g className="banner-books">
            <g transform="translate(55 61)"><rect width="55" height="75" rx="5" fill="#8d4d42"/><rect x="8" y="0" width="4" height="75" fill="#d5ad69"/><path d="M8 13h40M8 63h40" stroke="#e2c283" strokeWidth="2"/></g>
            <g transform="translate(119 79) rotate(-2 28 28)"><rect width="57" height="57" rx="5" fill="#506458"/><path d="M12 0v57M12 11h36M12 47h36" stroke="#d8b76d" strokeWidth="2"/></g>
            <g transform="translate(184 67)"><rect width="47" height="69" rx="4" fill="#ba8251"/><path d="M10 0v69M10 12h30M10 56h30" stroke="#f3d18a" strokeWidth="2"/><path d="M37 0v28l-5-5-5 5V0" fill="#c65148"/></g>
            <g transform="translate(269 69)"><rect width="50" height="67" rx="4" fill="#334e60"/><rect x="7" width="3" height="67" fill="#e0bd75"/><path d="M12 14h30M12 55h30" stroke="#cfad69" strokeWidth="2"/></g>
            <g transform="translate(350 84)"><rect width="64" height="52" rx="4" fill="#7c5940"/><path d="M10 0v52M10 9h44M10 42h44" stroke="#e4c380" strokeWidth="2"/></g>
            <g transform="translate(455 63)"><rect width="52" height="73" rx="4" fill="#8a5356"/><path d="M12 0v73M12 12h31M12 59h31" stroke="#e2c487" strokeWidth="2"/></g>
            <g transform="translate(521 75) rotate(2 26 30)"><rect width="51" height="61" rx="4" fill="#c29151"/><path d="M8 0v61M8 12h35M8 49h35" stroke="#f1dda4" strokeWidth="2"/></g>
            <g transform="translate(619 67)"><rect width="57" height="69" rx="4" fill="#3f5b53"/><path d="M10 0v69M10 12h38M10 57h38" stroke="#e5c87f" strokeWidth="2"/><path d="M47 0v29l-6-5-5 5V0" fill="#d87560"/></g>
            <g transform="translate(715 83)"><rect width="46" height="53" rx="4" fill="#824b3d"/><path d="M10 0v53M10 10h28M10 43h28" stroke="#e5c87f" strokeWidth="2"/></g>
            <g transform="translate(793 62)"><rect width="67" height="74" rx="4" fill="#4c5973"/><path d="M12 0v74M12 14h43M12 60h43" stroke="#dfc17c" strokeWidth="2"/></g>
          </g>
          <g className="banner-plant" stroke="#9bc28e" strokeWidth="4" strokeLinecap="round" fill="#678f67"><path d="M927 134v-42m0 19q-26-21-32-2 16 16 32 2m0-8q25-25 33-5-16 18-33 5"/><path d="M907 135h42" stroke="#ad8b61" strokeWidth="8"/></g>
          <g className="banner-lamp"><path d="M1072 0v28l-38 36" fill="none" stroke="#d9b46d" strokeWidth="8"/><path d="M1015 54h114l-18 47h-78z" fill="#c9964d" stroke="#f1d38e" strokeWidth="3"/><path d="M1032 63h80" stroke="#fff0bd" strokeWidth="2" opacity=".8"/><circle cx="1072" cy="58" r="5" fill="#ffe3a0"/></g>
          <g className="banner-dust" fill="#ffe6a7"><circle cx="1010" cy="150" r="2"/><circle cx="1081" cy="173" r="1.6"/><circle cx="1143" cy="130" r="2"/><circle cx="975" cy="203" r="1.4"/><circle cx="1103" cy="219" r="1.8"/></g>
        </> : null}
        {id === 'banner-sunrise' ? <>
          <rect width="1200" height="300" fill={`url(#${sky})`} />
          <ellipse cx="609" cy="180" rx="300" ry="85" fill={`url(#${light})`} opacity=".58" />
          <g className="banner-sunbeams" stroke="#fff0d1" strokeWidth="2" opacity=".17"><path d="M590 202 150 0M600 198 370 0M610 196 590 0M620 198 830 0M630 202 1115 0" /></g>
          <g className="banner-cloud-bands" fill="none" stroke="#ffe5cf" strokeLinecap="round"><path d="M80 105q95-26 189 0t197 0" strokeWidth="5" opacity=".34"/><path d="M752 87q88-25 174 0t190 0" strokeWidth="4" opacity=".26"/><path d="M365 143q90-18 180 1" strokeWidth="3" opacity=".32"/></g>
          <circle cx="610" cy="214" r="57" fill="#ffe0a4" opacity=".92"/><circle cx="610" cy="214" r="76" fill={`url(#${light})`} opacity=".65"/>
          <path d="M0 234 Q160 180 315 225 T633 214 T941 226 T1200 201 V300 H0Z" fill="#82627e" opacity=".54" />
          <path d="M0 251 Q154 203 330 247 T675 229 T1012 241 T1200 222 V300 H0Z" fill="#665573" opacity=".67" />
          <path d="M0 267 Q210 220 430 263 T820 247 T1200 257 V300 H0Z" fill="#465069" opacity=".86" />
          <path d="M0 282 Q232 249 438 280 T850 269 T1200 279 V300 H0Z" fill="#27354b" />
          <g className="banner-birds" fill="none" stroke="#3c455a" strokeWidth="2.4" strokeLinecap="round"><path d="M833 116q9-12 18 0 9-12 18 0"/><path d="M906 137q7-9 14 0 7-9 14 0"/><path d="M984 104q8-10 16 0 8-10 16 0"/></g>
        </> : null}
        {(id === 'banner-none' || !['banner-midnight', 'banner-library', 'banner-sunrise'].includes(id)) && <>
          <rect width="1200" height="300" fill={`url(#${sky})`} />
          <rect width="1200" height="300" fill={`url(#${dots})`} />
          <ellipse cx="1030" cy="-40" rx="330" ry="210" fill="#7d94b8" opacity=".08" />
          <path d="M0 278h1200" stroke="#8ea2bc" strokeOpacity=".08" />
        </>}
      </svg>}
      <span className="banner-bottom-scrim" />
    </div>
    {featured && <span className="banner-scene-copy"><strong>Your study space</strong><small>A little progress, every day</small></span>}
  </div>
}
