// Opening flags for 25 June 1950. Keys are save-file identifiers.
// Country civil flags are used where appropriate. Dependencies grouped under a
// metropolitan starter inherit that state's flag. Dimensions use the game's 30 x 20 frame.
// Period references: Swedish flag act of 1906 (https://runeberg.org/rikskal/1909/0004.html);
// Brazil, Decreto-Lei 4.545 of 1942 (https://legis.senado.gov.br/norma/529632/publicacao/36475444);
// Canadian Heritage, https://www.canada.ca/en/canadian-heritage/services/flag-canada-history/timeline-national-flag.html;
// contemporary variants and changes during the year: https://flaglog.com/1949 and https://flaglog.com/1950.
'use strict';
const History1950Flags = (() => {
  const designs = Object.create(null), byName = Object.create(null);
  const white = '#ffffff', red = '#ce1126', blue = '#003580', yellow = '#ffcc00';
  const black = '#000000', green = '#007a3d';
  const rect = (x,y,w,h,c) => '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'"/>';
  const field = c => rect(0,0,30,20,c);
  const path = (d,c) => '<path d="'+d+'" fill="'+c+'"/>';
  const circle = (x,y,r,c) => '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
  const group = (transform,svg) => '<g transform="'+transform+'">'+svg+'</g>';
  const repeat = (n,fn) => Array.from({length:n}, (_,i) => fn(i)).join('');
  function star(x,y,r,color,points=5,rotation=0) {
    const inner = points === 5 ? .382 : .44;
    const vertices = Array.from({length:points*2}, (_,i) => {
      const a = (rotation-90)*Math.PI/180 + i*Math.PI/points, d = i%2 ? r*inner : r;
      return (x+d*Math.cos(a)).toFixed(3)+','+(y+d*Math.sin(a)).toFixed(3);
    });
    return '<polygon points="'+vertices.join(' ')+'" fill="'+color+'"/>';
  }
  function add(name, palette, draw, detail) {
    const key = '1950-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'-');
    byName[name] = key;
    designs[key] = { label: detail ? name+' ('+detail+')' : name, f: palette, draw };
  }
  const bands = ([a,b,c]) => field(b)+rect(0,0,30,20/3,a)+rect(0,40/3,30,20/3,c);
  const half = ([a,b]) => field(a)+rect(0,10,30,10,b);
  const wide = ([a,b,c]) => field(a)+rect(0,10,30,5,b)+rect(0,15,30,5,c);
  const five = ([a,b,c]) => field(a)+rect(0,20/6,30,40/3,b)+rect(0,20/3,30,20/3,c);
  const triangle = (x,c) => path('M0 0L'+x+' 10L0 20Z',c);
  const stripe = (count,a,b) => field(a)+repeat(Math.floor(count/2), i => rect(0,(2*i+1)*20/count,30,20/count,b));
  const stroke = (d,c,w) => '<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="'+w+'"/>';
  function cross(x,y,w,h,c) { return rect(x,0,w,20,c)+rect(0,y,30,h,c); }

  // Nordic construction units (horizontal hoist/cross/fly and vertical field/cross/field).
  function nordic(name, palette, left, bar, length, top, height, inner=0) {
    const drawCross = (inset,color) => cross((left+inset)*30/length,(top+inset)*20/height,
      (bar-2*inset)*30/length,(bar-2*inset)*20/height,color);
    add(name,palette,([ground,outer,core]) => field(ground)+drawCross(0,outer)+(inner ? drawCross((bar-inner)/2,core) : ''));
  }
  nordic('Sweden',['#006aa7','#fecc02',white],5,2,16,4,10);
  nordic('Denmark',['#c8102e',white,red],12,4,37,12,28);
  nordic('Finland',[white,'#003580',white],5,3,18,4,11);
  nordic('Norway',['#ba0c2f',white,'#00205b'],6,4,22,6,16,2);
  nordic('Iceland',['#02529c',white,'#dc1e35'],7,4,25,7,18,2);
  add('Switzerland',[red,white,red],([a,b]) => rect(5,0,20,20,a)+rect(12.9,3.1,4.2,13.8,b)+rect(8.1,7.9,13.8,4.2,b));
  add('Greece',[blue,white,blue],([a,b]) => field(a)+cross(13.25,8.25,3.5,3.5,b),'land flag');
  add('Luxembourg',['#ef3340',white,'#00a3e0'],bands);
  add('Monaco',[red,white,red],half);
  add('Czechoslovakia',[white,red,blue],p => half(p)+triangle(15,p[2]));
  add('Yugoslavia',[blue,white,red],p => bands(p)+star(15,10,5.5,yellow)+star(15,10,4.9,p[2]));
  add('Saar Protectorate',[red,white,'#0055a4'],([a,b,c]) => field(a)+rect(0,0,9,20,c)+cross(9,8.5,3,3,b));
  add('Free Territory of Trieste',[red,white,red],([a,b]) => field(a)+path('M14.45 17V8.2q-2.1-.1-3.1-3 1.7.9 2.8.7L15 2l.85 3.9q1.3.2 2.8-.7-1 2.9-3.1 3V17z',b),'halberd');

  add('Bolivia',[red,yellow,green],bands,'civil flag');
  add('Peru',['#d91023',white,'#d91023'],([a,b,c]) => field(b)+rect(0,0,10,20,a)+rect(20,0,10,20,c),'civil flag');
  add('Colombia',['#fcd116','#003893',red],wide);
  add('Venezuela',['#f4cf21','#003893',red],p => bands(p)+repeat(7,i => {
    const a = (i-3)*20*Math.PI/180;
    return star(15+6*Math.sin(a),15-6*Math.cos(a),.92,white,5,(i-3)*20);
  }),'seven-star civil flag');
  add('Chile',[white,'#d52b1e','#0039a6'],p => half(p)+rect(0,0,10,10,p[2])+star(5,5,2.6,p[0]));
  add('Cuba',['#002a8f',white,'#cf142b'],([a,b,c]) => stripe(5,a,b)+triangle(13,c)+star(4.3,10,2.7,b));
  add('Panama',[white,red,'#072357'],([a,b,c]) => field(a)+rect(15,0,15,10,b)+rect(0,10,15,10,c)+star(7.5,5,3,c)+star(22.5,15,3,b));
  add('Honduras',['#0073cf',white,'#0073cf'],p => bands(p)+[[10,8.6],[20,8.6],[15,10],[10,11.4],[20,11.4]].map(([x,y]) => star(x,y,1,p[0])).join(''));
  add('El Salvador',['#0047ab',white,'#0047ab'],bands,'plain civil flag');
  add('Costa Rica',['#002b7f',white,red],five,'civil flag');

  // The Union Flag occupies the upper hoist quarter of both blue ensigns.
  // Commonwealth Gazette no. 29 (22 May 1909): https://www.pmc.gov.au/resources/australian-flags-booklet/timeline
  // New Zealand Ensign Act 1901: https://nzhistory.govt.nz/page/new-zealand-flag-confirmed
  const canton = p => group('scale(.5)',HistoryIdentity.designs.uk.draw(p));
  add('Australia',['#012169',white,'#c8102e'],p => field(p[0])+canton(p)+star(7.5,15,3.1,p[1],7)
    +[[22.5,3.3],[18.75,8.3],[25.85,7.1],[22.5,16.7]].map(([x,y]) => star(x,y,1.42,p[1],7)).join('')
    +star(24,11,.85,p[1]),'Commonwealth Star and five-star Southern Cross');
  add('New Zealand',['#012169',white,'#c8102e'],p => field(p[0])+canton(p)
    +[[22.5,4,1.5],[18.4,8.7,1.4],[26.2,7.3,1.22],[22.5,16,1.65]].map(([x,y,r]) => star(x,y,r,p[1])+star(x,y,r*.73,p[2])).join(''),'four white-bordered red stars');
  add('Ethiopia',[green,'#fcd116',red],bands,'civil flag');
  add('Liberia',[red,white,'#002868'],([a,b,c]) => stripe(11,a,b)+rect(0,0,8,100/11,c)+star(4,50/11,2.7,b));
  add('Egypt',['#008343',white,green],([a,b]) => field(a)+circle(14,10,6,b)+circle(15.8,10,5.1,a)
    +[[16,7.1],[18.4,10],[16,12.9]].map(([x,y]) => star(x,y,1.2,b)).join(''),'kingdom, crescent and three stars');
  add('Syria',[green,white,black],p => bands(p)+[8,15,22].map(x => star(x,10,2.1,red)).join(''));
  add('Jordan',[black,white,green],p => bands(p)+triangle(15,red)+star(5,10,1.7,p[1],7));
  add('Iraq',[black,white,green],p => bands(p)+path('M0 0H5L12 10L5 20H0Z',red)+star(4.7,6.8,1.6,p[1],7)+star(4.7,13.2,1.6,p[1],7),'kingdom, two seven-pointed stars');
  add('Turkey',['#e30a17',white,red],([a,b]) => field(a)+circle(11.2,10,5,b)+circle(12.45,10,4,a)+star(17.1,10,2.5,b,5,-90));
  // The Senussi emblem carried into the federal flag. Constitution of 1951, art. 7.
  // https://constitutionnet.org/sites/default/files/1951_-_libyan_constitution_english.pdf
  const senussi = (ground,emblem) => circle(14,10,3.7,emblem)+circle(15.1,10,3.15,ground)+star(18.1,10,1.9,emblem,5,-90);
  add('Cyrenaica',[black,white,black],([a,b]) => field(a)+senussi(a,b),'emirate');
  add('United Kingdom of Libya',[red,black,green],([a,b,c]) => field(b)+rect(0,0,30,5,a)+rect(0,15,30,5,c)+senussi(b,white),'December 1951');
  add('Pakistan',['#01411c',white,green],([a,b]) => field(a)+rect(0,0,7.5,20,b)+circle(18.5,10,5.7,b)+circle(20.15,8.6,5.1,a)+star(22.2,6.5,2.1,b,5,25));
  add('Muscat and Oman',['#d40000',white,red],([a]) => field(a),'plain red sultanate flag');
  add('Israel',[white,'#0038b8',white],([a,b]) => field(a)+rect(0,2,30,1.9,b)+rect(0,16.1,30,1.9,b)
    +stroke('M15 5.8l3.65 6.3h-7.3z M15 14.2l-3.65-6.3h7.3z',b,.64));
  add('Lebanon',[red,white,green],([a,b,c]) => field(a)+rect(0,5,30,10,b)
    +path('M15 5l-2.2 2.2 1.15-.2-2.8 2 1.55-.25-3.2 2.1 1.85-.3-2.1 1.6q3 .25 5.1-.55l-.28 2.2-1.3 1.2h4.6l-1.4-1.2-.25-2.2q2.4.85 5.05.55l-2.3-1.65 1.7.3-3.3-2.1 1.55.25-2.7-2 1.25.25z',c),'cedar simplified');
  add('Thailand',[red,white,'#2d2a4a'],five);
  add('Burma',['#cf142b','#00247d',white],([a,b,c]) => field(a)+rect(0,0,15,10,b)+star(7.5,5,2.35,c)
    +repeat(5,i => {const t = (i*72-90)*Math.PI/180; return star(7.5+4*Math.cos(t),5+3.5*Math.sin(t),.92,c);}),
    '1948 Union flag');
  add('North Korea',['#024fa2',white,'#ed1c27'],([a,b,c]) => field(a)+rect(0,3.4,30,13.2,b)+rect(0,3.75,30,12.5,c)
    +circle(10,10,4.35,b)+star(10,10,3.65,c),'1948 design');
  // The two administrations flew their respective flags at equal height.
  // https://parliament.gov.vu/images/Vanuatu_Parliamentary_Handbook.pdf
  add('New Hebrides',['#777777',white,black],([a]) => field(a),'neutral swatch for the joint British and French administration');
  designs['1950-unidentified'] = {label:'Neutral swatch (June 1950 flag unverified)', f:['#777777',white,black], draw:([a]) => field(a)};

  // West Berlin used the city civil flag with the bear centred until 1954.
  // https://www.crwflags.com/fotw/FLAGS/de-be913.html
  add('West Berlin',[red,white,black],([a,b,c]) => field(a)+rect(0,4,30,12,b)
    +path('M13.9 7.3l-.8-.1-.9.7-1-.3-.2-.9.9-.3.4-.7.9-.1q.2-.9.8-.6l.4.5q1.5.2 1.5 1.5l-.2 1.1.6 1.3q1.4 2.3.9 3.7l-.7 1.1.8 1.1-1.7.1-.65-1.35.25-1.35-.8.7-.7 1.2.1.8-1.8.05.1-.8 1.1-1.6.5-2-.35-.85-1 1-1.3-.15-.45-.7 1.4.05 1.25-1.7-.3-.5-1.1.5-1.2-.5-.1-.7 1.4.25z',c),'civil flag, centred bear simplified');
  // The eagle of St John, pillars and crowned quartered shield of the 1945 model.
  add('Spain',['#aa151b','#f1bf00',black],([a,b,c]) => field(a)+rect(0,5,30,10,b)
    +path('M11.6 6.4l-.8-.7.6-.4 1 .2.4.7-.2.8 1.1.3 2.4-1-.5 3.7-1.1 2.4-1.5-.7-.1 1.4 1.2 1.3-2.1-.7-2.2.7 1.3-1.6-.4-1.2-1.4.7L8 10l-.5-3.7 2.6 1z',c)
    +path('M10 8h3.5v2.6q-.2 1.2-1.75 1.9Q10 11.8 10 10.6z',a)+rect(10.2,8.2,1.4,1.5,b)+rect(11.8,9.8,1.4,1.35,b)
    +rect(7.3,9,.55,3.9,white)+rect(15.7,9,.55,3.9,white),'1945 eagle arms simplified');
  add('Bulgaria',[white,'#00966e','#d62612'],p => bands(p)
    +circle(4.1,3.4,2.05,'#7194b4')+stroke('M3.7 5.7Q.9 4.6 2.4 1.9M4.5 5.7q2.8-1.1 1.3-3.8','#d6ad53',.65)
    +path('M4.3 2.35l.7.3-.25.55.2.8.7.5-.2.35-.9-.45-.25-.6-.6.6-.5.6-.55-.15.65-1.2-.35-.3-.6.2-.15-.4 1-.5.35-.65z','#d6ad53')
    +star(4.1,1.55,.65,p[2])+path('M2.2 5.15l1.8.35 1.9-.35-.3.7-1.6.45-1.6-.45z',p[2]),'1948 lion-and-wheat arms simplified');
  // Yellow and red striped Foix / Catalonia quarters, mitre and Béarn cattle.
  add('Andorra',['#14348b','#f9cf28','#c52238'],([a,b,c]) => field(b)+rect(0,0,9.7,20,a)+rect(20.3,0,9.7,20,c)
    +path('M11.8 6.5h6.4v4.2q0 2-3.2 3.1-3.2-1.1-3.2-3.1z','#a97635')
    +rect(12.2,7,2.6,2.4,c)+path('M12.65 8.9l.9-1.6.8 1.6z',b)+rect(15.1,7,2.6,2.4,b)
    +rect(12.3,9.7,2.5,2.4,b)+repeat(3,i=>rect(15.45+i*.8,7,.33,2.4,c)+rect(12.55+i*.8,9.7,.35,2.4,c))
    +rect(15.15,9.7,2.4,2.35,b)+stroke('M15.4 10.3h1.7m-1.7.9h1.7',c,.4),'quartered arms simplified');
  add('Vatican City',['#ffe000',white,'#adadad'],([a,b,c]) => rect(5,0,10,20,a)+rect(15,0,10,20,b)
    +stroke('M17.3 8l6.1 6.3','#c09530',.85)+stroke('M22.8 8l-6 6.3',c,.85)
    +circle(17.3,13.9,1,c)+circle(17.3,13.9,.46,b)+circle(23,13.9,1,'#c09530')+circle(23,13.9,.46,b)
    +stroke('M17 7.8l.8-.9.9 1m4.3.1-.8-.9-.9 1','#aa8a4e',.7)
    +path('M18.2 8.8q-.15-2.6 1.8-4.1 2 1.5 1.8 4.1z','#d4bb7b')
    +stroke('M18.5 7.2h3m-3.15.8h3.35M20 4.9V3.4m-.65.65h1.3','#9c8137',.35)
    +stroke('M17.9 12.7q2.2 2.9 4.4 0','#ba2430',.45),'1929 keys and tiara simplified');
  add('Nepal',['#ae1932','#142f74',white],([a,b,c]) =>
    path('M6 19V.5L22.8 9H13l11.5 10z',b)+path('M6.8 18.3V1.8l13 6.5H11l11.2 10z',a)
    +path('M8.1 4.5q1.8 2 3.7.2-.9 2.8-3.2 1.1z',c)+star(10.2,5.15,.8,c,8)+star(10.5,14.4,2,c,12),'pre-1962 pennants, celestial faces simplified');
  // A 1951 colour photograph is described in https://www.crwflags.com/FOTW/FLAGS/in-sk.html.
  add('Sikkim',[white,'#bd2833','#22669a'],([a,b,c]) => field(b)+rect(0,1.2,28.8,17.6,a)+rect(0,1.7,28.3,16.6,c)
    +rect(0,2.2,27.8,15.6,a)+circle(14,10,4.2,b)+circle(14,10,3.5,'#e4b94e')+circle(14,10,2.8,a)
    +repeat(8,i=>group('rotate('+i*45+' 14 10)',rect(13.8,7.2,.4,2.8,b)))+circle(14,10,.95,b),
    'pre-1962 wheel and three-sided border; minor religious ornaments omitted');
  add('Tibet',['#c41b35','#153c82','#edc340'],([a,b,c]) => field(b)
    +repeat(6,i=>{const edge=[[0,17],[0,8],[0,0],[6,0],[11,0],[15,0],[19,0],[24,0],[30,0],[30,8],[30,16],[30,20],[0,20]];
      const [x,y]=edge[i*2], [u,v]=edge[i*2+1];return path('M15 13L'+x+' '+y+'L'+u+' '+v+'Z',a);})
    +circle(15,12,3.4,c)+path('M0 20l15-9 15 9z',white)
    +[0,1].map(i=>group(i?'translate(30 0) scale(-1 1)':'translate(0 0)',
      path('M6.8 17.9l1.4-1.6 2-.4.8-1.7 1.1-.6 1 .8-.55.95-1 .25-.25.7 1.3.2.35.65-1.7.1-.75-.45-.65 1.05-1.25.55-.25-.5.75-1-.9.15-.9 1.1z','#368e72'))).join('')
    +circle(15,16.8,1.1,c)+circle(14.6,17.4,.55,a)+circle(15.4,17.4,.55,b)
    +rect(0,0,30,.65,c)+rect(0,0,.65,20,c)+rect(0,19.35,30,.65,c),'snow lions and jewels simplified');

  // The public-domain illustrations below retain their detailed arms, lettering and stars.
  // Each original Commons filename is listed beside its entry. Raster sources and credits:
  // https://github.com/polarorb/untitled-grand-strategy/blob/6f761fd879131ae889fabf2e911715bf0cf1c2d8/assets/CREDITS.md
  // Ecuador: https://github.com/StevenACZ/ww2-movie-map/blob/3441f9f4a59ba06252433f31ab7b206bd9d43d02/public/flags/CREDITS.md
  // Each local PNG contains the original image followed by three white alpha masks.
  // Only custom field colours need the masks. Save files retain just the key and palette.
  let maskSerial = 0;
  function artwork(name, code, palette, detail) {
    add(name,palette,colors => {
      const image = '<image href="assets/flags/1950/'+code+'.png" width="30" height="80" preserveAspectRatio="none"';
      let svg = '<svg width="30" height="20" viewBox="0 0 30 20" overflow="hidden">'+image+' y="0"/>';
      colors.forEach((color,i) => {
        if (color === palette[i]) return;
        const id = 'hist1950mask'+(++maskSerial);
        svg += '<mask id="'+id+'" maskUnits="userSpaceOnUse" x="0" y="0" width="30" height="20">'
          +image+' y="'+(-20*(i+1))+'"/></mask><rect width="30" height="20" fill="'+color+'" mask="url(#'+id+')"/>';
      });
      return svg+'</svg>';
    },detail);
  }

  // Commons: Flag of Afghanistan (1931â€“1973).svg
  artwork("Afghanistan", "AFG", ["#000000", "#049c04", "#bc0404"], "1931 royal flag");
  // Commons: Flag of Albania (1946â€“1992).svg
  artwork("Albania", "ALB", ["#cc1100", "#000000", "#680900"], "eagle with red star");
  // Commons: Flag of Argentina.svg
  artwork("Argentina", "ARG", ["#74acdf", "#ffffff", "#a2c8ea"], "Sun of May");
  // Commons: Flag of Brazil (1889â€“1960).svg
  artwork("Brazil", "BRA", ["#009440", "#ffcb00", "#302681"], "1889 model, 21 stars");
  // Commons: Flag of Bhutan (1949â€“1956).svg
  artwork("Bhutan", "BTN", ["#efb22d", "#b50a1e", "#ffffff"], "1949 dragon flag");
  // Commons: Flag of Canada (1921â€“1957).svg
  artwork("Canada", "CAN", ["#c8102e", "#ffffff", "#012169"], "Red Ensign, 1921 arms with green maple leaves");
  // Commons: Flag of the Dominican Republic.svg
  artwork("Dominican Republic", "DOM", ["#002d62", "#ce1126", "#ffffff"], "quartered flag with arms");
  // Commons: Flag of Ecuador (1900â€“2009).svg
  artwork("Ecuador", "ECU", ["#ffdd00", "#ed1d26", "#034ea4"], "1900 arms");
  // Commons: Flag of Guatemala (1871â€“1968).svg
  artwork("Guatemala", "GTM", ["#4997d0", "#ffffff", "#662d04"], "1871 arms");
  // Commons: Flag of Haiti (1820â€“1849, 1859â€“1964).svg
  artwork("Haiti", "HTI", ["#00369c", "#d21034", "#ffffff"], "blue and red with republican arms");
  // Commons: Flag of Hungary (1949-1956).svg
  artwork("Hungary", "HUN", ["#cd2a3e", "#436f4d", "#ffffff"], "1949 Rákosi arms");
  // Commons: State flag of Iran (1933â€“1964).svg
  artwork("Iran", "IRN", ["#da0000", "#239f40", "#ffffff"], "lion-and-sun state flag");
  // Commons: Flag of South Korea (1949â€“1984).svg
  artwork("South Korea", "KOR", ["#ffffff", "#da251d", "#29166f"], "1949 Taegeukgi");
  // Commons: Flag of Liechtenstein (1937â€“1982).svg
  artwork("Liechtenstein", "LIE", ["#ce1126", "#002b7f", "#ffd83d"], "1937 crown");
  // Commons: Flag of Ceylon (1948â€“1951).svg
  artwork("Ceylon", "LKA", ["#9c1e3d", "#ffce00", "#212000"], "lion flag before the 1951 stripes");
  // Commons: Flag of Mexico (1934-1968).svg
  artwork("Mexico", "MEX", ["#076d4a", "#d32927", "#ffffff"], "1934 eagle");
  // Commons: Flag of the Mongolian People's Republic (1945â€“1992).svg
  artwork("Mongolia", "MNG", ["#dc171c", "#17a6e0", "#fbea0f"], "1945 starred Soyombo");
  // Commons: Flag of Nicaragua (1908â€“1971).svg
  artwork("Nicaragua", "NIC", ["#0067c6", "#ffffff", "#ffe464"], "1908 arms");
  // Commons: Flag of the Philippines (1936â€“1985, 1986â€“1998).svg
  artwork("Philippines", "PHL", ["#bf0d3e", "#041e42", "#ffffff"], "1936 blue-over-red flag");
  // Commons: Flag of Portugal.svg
  artwork("Portugal", "POR", ["#ff0000", "#006600", "#ffffff"], "armillary sphere and shield");
  // Commons: Flag of Paraguay (1842â€“1954).svg
  artwork("Paraguay", "PRY", ["#ce1126", "#0038a8", "#ffffff"], "1842 obverse seal");
  // Commons: Flag of Romania (1948â€“1952).svg
  artwork("Romania", "ROU", ["#002b7f", "#ce1126", "#fcd116"], "1948 arms before the red star");
  // Commons: Flag of Saudi Arabia (1938â€“1973).svg
  artwork("Saudi Arabia", "SAU", ["#006c35", "#ffffff", "#6fac8d"], "pre-1973 shahada and sword");
  // Commons: Flag of San Marino (preâ€“2011).svg
  artwork("San Marino", "SMR", ["#ffffff", "#0081c4", "#4da7d6"], "historic three-tower arms");
  // Commons: Flag of Uruguay.svg
  artwork("Uruguay", "URY", ["#ffffff", "#0038a8", "#2756b5"], "nine stripes and Sun of May");
  // Commons: Flag of the Mutawakkilite Kingdom of Yemen.svg
  artwork("Yemen", "YEM", ["#ce1126", "#ffffff", "#f4c9ce"], "Mutawakkilite sword and five stars");
  // Commons: Flag of South Africa (1928â€“1994, dark colors).svg
  artwork("Union of South Africa", "ZAF", ["#003884", "#ff8400", "#ffffff"], "1928 flag with three inset flags");
  return { designs, byName };
})();
