const Sample = (() => {
  const chair = (x,y,r=0) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x="-10" y="-9" width="20" height="18" rx="4"/><path d="M-9 5H9" fill="none"/></g>`;
  const plant = (x,y,s=1) => `<g transform="translate(${x} ${y}) scale(${s})" stroke="#68766b" fill="#e4e9db"><circle r="12" fill="#f4f3e9"/><path d="M0 0Q-16-14-6-12Q4-9 0 0M0 0Q14-17 12-6Q9 4 0 0M0 0Q18 10 7 12Q-1 9 0 0M0 0Q-13 15-12 5Q-8-1 0 0"/></g>`;
  const bed = (x,y,w,h) => `<g transform="translate(${x} ${y})" fill="#f5f3eb" stroke="#738078" stroke-width="1.15">
    <rect x="-4" y="-5" width="${w+8}" height="8" rx="2" fill="#d9ded2"/>
    <rect width="${w}" height="${h}" rx="4"/>
    <rect x="5" y="5" width="${w/2-8}" height="22" rx="5" fill="#fffdf5"/>
    <rect x="${w/2+3}" y="5" width="${w/2-8}" height="22" rx="5" fill="#fffdf5"/>
    <path d="M0 35Q${w/2} 30 ${w} 35V${h-5}Q${w} ${h} ${w-5} ${h}H5Q0 ${h} 0 ${h-5}Z" fill="#e8e9df"/>
    <path d="M0 45H${w}M8 49V${h-5}M${w-8} 49V${h-5}" fill="none" stroke="#a0a99c"/>
  </g>`;
  const label = (x,y,cn,en) => `<g text-anchor="middle" font-family="'Microsoft YaHei','PingFang SC',Arial,sans-serif" stroke="none" fill="#526257"><text x="${x}" y="${y}" font-size="16" font-weight="650">${cn}</text><text x="${x}" y="${y+14}" font-size="8.5" letter-spacing="1.3" fill="#829084">${en}</text></g>`;
  const rect = (x,y,w,h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  const wallRects = [
    [120,100,760,12],[868,112,12,416],[120,528,760,12],
    [120,112,12,208],[120,392,12,136],
    [492,112,12,174],[492,362,12,166],
    [328,112,12,95],[132,243,135,12],
    [710,112,12,174],[504,286,59,12],[635,286,119,12],[826,286,42,12],
    [504,362,130,12],[708,362,160,12]
  ];
  const segments = [
    [126,106,874,106],[874,106,874,534],[126,534,874,534],
    [126,106,126,314],[126,398,126,534],[498,106,498,292],[498,368,498,534],
    [334,106,334,207],[132,249,267,249],[716,106,716,292],
    [504,292,563,292],[635,292,754,292],[826,292,868,292],
    [504,368,634,368],[708,368,868,368]
  ];
  const architecture = `
    <g stroke="#829084" stroke-width="1" fill="none">
      <path d="M120 540H490V602H120Z" fill="#f8f8ef" stroke="#66766b" stroke-width="2"/>
      <path d="M124 544H486V598H124ZM124 592H486M130 540V602M480 540V602"/>
      <path d="M136 550H475M136 560H475M136 570H475M136 580H475M136 590H475" stroke="#cbd2c4" stroke-width=".75"/>
    </g>
    <rect x="120" y="100" width="760" height="440" fill="#fbfaf4"/>
    <g fill="#f6f5eb" stroke="none">
      <rect x="132" y="112" width="196" height="131"/><rect x="722" y="112" width="146" height="174"/>
      <rect x="504" y="298" width="364" height="64" fill="#f1f3e9"/>
    </g>
    <g stroke="#788479" stroke-width="1.15" fill="#f5f4e9">
      <path d="M134 113H324V143H162V226H134Z" fill="#e8ebdd"/>
      <path d="M134 147H162M134 181H162M169 113V143M226 113V143M279 113V143"/>
      <rect x="178" y="117" width="39" height="22" rx="3" fill="#faf9ef"/>
      <rect x="184" y="120" width="25" height="16" rx="2"/>
      <path d="M196 117V123M210 124h4"/>
      <rect x="235" y="116" width="34" height="24" rx="2" fill="#faf9ef"/>
      <circle cx="244" cy="124" r="4"/><circle cx="259" cy="124" r="4"/>
      <circle cx="244" cy="134" r="3"/><circle cx="259" cy="134" r="3"/>
      <g transform="translate(419 187)">
        ${chair(-22,-34)}${chair(22,-34)}${chair(-22,34)}${chair(22,34)}
        <rect x="-42" y="-25" width="84" height="50" rx="10" fill="#ecebdd"/>
        <ellipse cx="0" cy="0" rx="7" ry="5" fill="#d3ddca"/>
      </g>
      <g>
        <rect x="245" y="377" width="162" height="128" rx="3" fill="#f0eee1" stroke="#aab1a1"/>
        <path d="M250 384H401V498H250Z" fill="none" stroke="#c2c7b7" stroke-width=".8"/>
        <path d="M259 389H392M259 493H392" stroke="#c7caba" stroke-width=".8"/>
        <rect x="172" y="362" width="66" height="126" rx="8" fill="#e8e8d9"/>
        <rect x="177" y="367" width="13" height="116" rx="5" fill="#d6dece"/>
        <rect x="191" y="370" width="40" height="35" rx="5"/>
        <rect x="191" y="407" width="40" height="35" rx="5"/>
        <rect x="191" y="444" width="40" height="35" rx="5"/>
        <path d="M181 366H234V375H190M181 484H234V475H190" fill="#e0e4d5"/>
        <rect x="283" y="405" width="66" height="43" rx="15" fill="#e6e3d3"/>
        <ellipse cx="305" cy="426" rx="7" ry="5" fill="#c7d4bc"/>
        <path d="M319 416l12 3-3 12-12-3Z" fill="#f8f7ed"/>
        <rect x="461" y="407" width="18" height="84" rx="2" fill="#e3e5d7"/>
        <path d="M465 419V478" stroke="#67776b" stroke-width="3"/>
      </g>
      ${plant(151,300,1.15)}${plant(444,510,.9)}
      ${bed(538,124,111,115)}
      <rect x="508" y="130" width="25" height="24" rx="2"/><rect x="654" y="130" width="25" height="24" rx="2"/>
      <circle cx="520" cy="142" r="5" fill="#dce3d3"/><circle cx="666" cy="142" r="5" fill="#dce3d3"/>
      <rect x="681" y="150" width="21" height="95" rx="2" fill="#e7e8dc"/><path d="M685 153V242M681 197H702"/>
      <g fill="#f8f7ee">
        <rect x="733" y="120" width="57" height="44" rx="4"/><rect x="739" y="125" width="45" height="34" rx="9"/>
        <circle cx="762" cy="142" r="3" fill="#a3b09f"/>
        <rect x="813" y="121" width="42" height="55" rx="3"/>
        <path d="m815 123 38 51m0-51-38 51" stroke="#b6beb0"/>
        <rect x="738" y="186" width="29" height="13" rx="4"/><path d="M738 198q0 27 15 27t14-27Z"/>
        <rect x="807" y="185" width="47" height="43" rx="5"/><rect x="813" y="190" width="35" height="32" rx="8"/>
      </g>
      ${bed(594,392,142,96)}
      <rect x="563" y="397" width="25" height="25" rx="3"/><rect x="742" y="397" width="25" height="25" rx="3"/>
      <circle cx="575" cy="409" r="5" fill="#dce3d3"/><circle cx="754" cy="409" r="5" fill="#dce3d3"/>
      <rect x="810" y="389" width="43" height="70" rx="2" fill="#e7e8dc"/><path d="M831 389V459M810 424H853"/>
      <rect x="514" y="431" width="28" height="58" rx="2" fill="#e7e8dc"/>
      ${plant(842,500,.9)}${plant(145,571,.9)}${plant(463,572,.9)}
    </g>
    <!--SAMPLE_WALLS-->
    <g fill="#f4f7ee" stroke="#637166" stroke-width="1.2">
      <path d="M170 100H286V112H170Z M529 100H660V112H529Z M880 154V245H868V154Z M880 405V491H868V405Z M180 528H430V540H180Z"/>
      <path d="M170 106H286M229 100V112M529 106H660M595 100V112M874 154V245M868 200H880M874 405V491M868 448H880M180 534H430M305 528V540" fill="none"/>
    </g>
    <g fill="none" stroke="#738078" stroke-width="1.45">
      <path d="M132 320H204M132 392A72 72 0 0 0 204 320"/>
      <path d="M267 243V175M267 175A68 68 0 0 1 335 243"/>
      <path d="M563 286V214M563 214A72 72 0 0 1 635 286"/>
      <path d="M754 286V214M754 214A72 72 0 0 1 826 286"/>
      <path d="M634 374V448M634 448A74 74 0 0 0 708 374"/>
    </g>
    ${label(228,207,'厨房','KITCHEN')}
    ${label(418,254,'餐厅','DINING')}
    ${label(359,334,'客厅','LIVING')}
    ${label(609,263,'主卧','BEDROOM 01')}
    ${label(795,254,'卫浴','BATH')}
    ${label(705,333,'过道','HALL')}
    ${label(709,508,'次卧','BEDROOM 02')}
    ${label(306,568,'阳台','BALCONY')}
  `;
  const dimensions = `<g fill="none" stroke="#819084" stroke-width="1">
    <path d="M120 91V50M492 91V68M716 91V68M880 91V50M120 56H880M120 76H880"/>
    <path d="m116 60 8-8m364 28 8-8m216 8 8-8m156-12 8-8m-764 28 8-8m748 8 8-8"/>
    <path d="M110 100H75M110 320H91M110 540H75M82 100V540M98 100V540"/>
    <path d="m78 104 8-8m-8 448 8-8m8-212 8-8"/>
    <path d="M120 610V628M490 610V628M120 620H490m-374 4 8-8m362 8 8-8"/>
  </g>
  <g fill="#66776a" font-family="Arial,sans-serif" font-size="11" text-anchor="middle" letter-spacing="1">
    <text x="500" y="50">12 600</text><text x="306" y="71">6 200</text><text x="604" y="71">3 700</text><text x="797" y="71">2 700</text>
    <text transform="translate(75 320) rotate(-90)">7 300</text><text x="305" y="615">6 100</text>
  </g>
  <g transform="translate(928 117)" stroke="#5d7061" fill="none" stroke-width="1.4"><text x="0" y="-21" fill="#526356" stroke="none" font-size="12" font-family="Arial" text-anchor="middle" font-weight="bold">N</text><circle r="15"/><path d="m0-13 5 19-5-4-5 4Z" fill="#5d7061"/></g>`;
  function wallArt(p){
    const unit=p.metersPerUnit||.01,out=[];
    for(const w of p.walls||[]){
      const m=/^wall-demo-(\d+)$/.exec(w.id||''),i=m?Number(m[1]):-1,seg=i>=0?segments[i]:null;
      if(!seg)continue;
      if(Math.abs(w.a.x-seg[0])<.01&&Math.abs(w.a.y-seg[1])<.01&&Math.abs(w.b.x-seg[2])<.01&&Math.abs(w.b.y-seg[3])<.01&&wallRects[i]){out.push(rect(...wallRects[i]));continue}
      const dx=w.b.x-w.a.x,dy=w.b.y-w.a.y,len=Math.hypot(dx,dy);if(!len)continue;
      const h=(w.thickness||.16)/unit/2,nx=-dy/len*h,ny=dx/len*h;
      const pts=[[w.a.x+nx,w.a.y+ny],[w.b.x+nx,w.b.y+ny],[w.b.x-nx,w.b.y-ny],[w.a.x-nx,w.a.y-ny]].map(q=>q[0].toFixed(2)+' '+q[1].toFixed(2)).join(' ');
      out.push('<polygon points="'+pts+'"/>');
    }
    return '<g fill="#cbd3c5" stroke="#48584d" stroke-width="1.8" stroke-linejoin="round">'+out.join('')+'</g>';
  }
  const architectureFor = p => architecture.replace('<!--SAMPLE_WALLS-->',wallArt(p));
  const svg = (content=architecture+dimensions, viewBox='0 0 1000 650') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${content}</svg>`;
  const roomArt = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 330" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="wall" x2="1" y2="1"><stop stop-color="#e9e2d2"/><stop offset="1" stop-color="#c7bdab"/></linearGradient>
      <linearGradient id="floor" x2=".2" y2="1"><stop stop-color="#b99d78"/><stop offset="1" stop-color="#e0c6a1"/></linearGradient>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#a9c4c4"/><stop offset="1" stop-color="#e4dfc5"/></linearGradient>
      <linearGradient id="sofa" x2=".1" y2="1"><stop stop-color="#c6c7b5"/><stop offset="1" stop-color="#8c9684"/></linearGradient>
    </defs>
    <path d="M0 0H600L461 67H143Z" fill="#ebe5d7"/>
    <path d="M0 0 143 67V209L0 330Z" fill="#d8ceba"/>
    <path d="M143 67H461V209H143Z" fill="url(#wall)"/>
    <path d="M461 67 600 0V330L461 209Z" fill="#b7a78d"/>
    <path d="M0 330 143 209H461L600 330Z" fill="url(#floor)"/>
    <g stroke="#987e60" stroke-width="1" opacity=".55"><path d="M0 302 600 302M35 273H565M72 241H528M115 220H485M143 209 58 330M193 209 157 330M249 209 250 330M303 209 346 330M355 209 441 330M409 209 534 330M461 209 600 304"/></g>
    <path d="M160 78H319V202H160Z" fill="#8b8d7c"/>
    <path d="M165 82H314V197H165Z" fill="url(#sky)"/>
    <path d="m165 159 25-18 25 10 25-22 29 20 23-14 22 17v45H165Z" fill="#aab49c"/>
    <path d="m165 172 26-9 30 8 31-12 31 11 31-8v35H165Z" fill="#899e86"/>
    <g stroke="#777c6c" stroke-width="4"><path d="M239 80V199M164 146H315"/></g>
    <path d="M153 74Q162 110 156 207L170 205Q164 159 175 76Z M303 76Q314 134 307 203L323 205Q318 126 329 74Z" fill="#d7cfb8" stroke="#b8ad96"/>
    <path d="M335 90H438V161H335Z" fill="#766b57"/><path d="M339 94H434V157H339Z" fill="#dad5bf"/>
    <path d="M342 149 365 113 384 135 401 106 431 143V154H342Z" fill="#9eaa92"/>
    <path d="M340 183H449V212H340Z" fill="#a28b6c"/><path d="M338 180H451V186H338Z" fill="#cfb18a"/>
    <path d="M349 212v9m90-9v9" stroke="#776349" stroke-width="4"/>
    <path d="M94 265 220 224 404 240 495 290 321 325 112 302Z" fill="#d0c7ae" stroke="#b1a78d" stroke-width="2"/>
    <g fill="#635f4d" opacity=".2"><ellipse cx="226" cy="258" rx="123" ry="19"/><ellipse cx="356" cy="282" rx="65" ry="13"/></g>
    <path d="M106 213 137 183 278 190 294 219 263 252 114 247Z" fill="url(#sofa)" stroke="#7e8976" stroke-width="2"/>
    <path d="M117 214 143 187 272 193 286 212 258 229Z" fill="#c8cbb8" stroke="#929b88" stroke-width="2"/>
    <path d="M116 225 258 236 288 216 287 233 263 258 116 252Z" fill="#a6ad99" stroke="#7f8976" stroke-width="2"/>
    <path d="m143 187 7-24 119 8 10 22-13 11-119-8Z" fill="#b5bca6" stroke="#8c9781" stroke-width="2"/>
    <path d="m153 169 51 4-4 24-51-4Zm55 4 55 4 7 19-9 6-57-5Z" fill="#c8cbb9" stroke="#919b85" stroke-width="1.5"/>
    <path d="m107 212 14-17 16 2-11 19-1 28-17 6Z M258 224l22-17 15 3-4 20-25 26-11-5Z" fill="#b4bba7" stroke="#85917c" stroke-width="2"/>
    <path d="m148 190 15-20 24 6-8 20Z" fill="#b78e6c" stroke="#987556"/>
    <path d="m231 196 12-20 19 3 5 16-15 7Z" fill="#e0d7bc" stroke="#aaa28d"/>
    <path d="m318 260 5 25m58-28 9 21m-46-5 2 17" stroke="#715d45" stroke-width="4"/>
    <path d="M303 253q9-15 39-19 31-4 50 12 12 11-7 20-29 12-59 2-24-7-23-15Z" fill="#b3936b" stroke="#8e724f" stroke-width="2"/>
    <path d="M326 247l19-5 16 6-19 7Z" fill="#e0d6bc" stroke="#9c8a69"/>
    <path d="M365 239q-8 6-4 13 6 5 12 0 5-7-2-13Z" fill="#d7d0b3" stroke="#9f9a7e"/>
    <path d="M488 228l-9 26q14 11 29 0l-5-26Z" fill="#af9879" stroke="#89745d"/>
    <g stroke="#708466" stroke-width="2" fill="#819375"><path d="M495 232q-2-49-16-66m16 65q7-45 21-68m-20 66q-11-32-29-43m30 40q9-28 27-36" fill="none"/><path d="M482 184q-21-20-13-28 18 2 13 28Zm18-7q1-27 16-29 5 18-16 29Zm-23 27q-19-5-25-17 15-5 25 17Zm32-1q8-22 25-21-2 15-25 21Z"/></g>
    <path d="M0 0 143 67 461 67 600 0" fill="none" stroke="#d0c6b3" stroke-width="2"/>
    <path d="m174 209 71 0 91 78-89-5Z" fill="#fff3cc" opacity=".18"/>
  </svg>`;
  return {architecture,architectureFor,dimensions,segments,svg,roomArt,fit:{x:38,y:25,w:923,h:610}};
})();
