/* Layered New Year card artwork using the supplied illustrations. */
window.NewYearArt = (() => {
  const W=756,H=1344;
  const path='assets/new-year/';
  const files={
    sunrise:'01_fuji_lake.jpg',shrine:'02_shrine_torii.jpg',washi:'03_washi_gold.jpg',
    sheep:'04_white_sheep.webp',sun:'05_sunrise_sun.webp',kadomatsu:'06_kadomatsu.webp',
    mochi:'07_kagamimochi.webp',plum:'08_plum_branch.webp',fan:'09_red_fan.webp',
    petals:'10_gold_petals.webp',mizuhiki:'11_mizuhiki.webp'
  };
  const bounds={
    sheep:[142,107,735,836],sun:[72,74,878,877],kadomatsu:[28,116,809,962],
    mochi:[133,82,757,860],plum:[68,63,1005,740],fan:[70,69,1011,757],
    petals:[25,67,1056,743],mizuhiki:[212,72,610,879]
  };
  const images={},pending={};
  const clamp=v=>Math.max(0,Math.min(1,v));
  const smooth=v=>{v=clamp(v);return v*v*(3-2*v)};
  const palettes={
    sunrise:{ink:'#fff8e8',secondary:'#ffe1aa',shadow:'rgba(27,20,49,.75)',gold:'#f5d7a2'},
    shrine:{ink:'#773c33',secondary:'#8d5040',shadow:'rgba(255,248,235,.85)',gold:'#a36b39'},
    washi:{ink:'#8a2f30',secondary:'#9a6741',shadow:'rgba(255,248,235,.85)',gold:'#b18445'}
  };
  const font='"Hiragino Mincho ProN","Yu Mincho","Noto Serif CJK JP",serif';
  const sans='"Hiragino Kaku Gothic ProN","Yu Gothic",Meiryo,sans-serif';

  function loadOne(key){
    if(images[key])return Promise.resolve(images[key]);
    if(pending[key])return pending[key];
    pending[key]=new Promise((resolve,reject)=>{
      const im=new Image();
      im.onload=()=>{images[key]=im;resolve(im)};
      im.onerror=()=>{delete pending[key];reject(new Error('素材の読み込みに失敗しました: '+key))};
      im.src=path+files[key];
    });
    return pending[key];
  }
  function load(keys=Object.keys(files)){return Promise.all(keys.map(loadOne))}
  function sprite(c,key,x,y,width,{alpha=1,angle=0,flip=false}={}){
    const img=images[key],b=bounds[key];if(!img||alpha<=0)return;
    const [sx,sy,sw,sh]=b,hh=width*sh/sw;
    c.save();c.globalAlpha=clamp(alpha);c.translate(x,y);c.rotate(angle);if(flip)c.scale(-1,1);
    c.drawImage(img,sx,sy,sw,sh,-width/2,-hh/2,width,hh);c.restore();
  }
  function text(c,str,y,size,color,{weight='normal',family=font,max=660,shadow='transparent'}={}){
    c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.font=weight+' '+size+'px '+family;
    c.shadowColor=shadow;c.shadowBlur=shadow==='transparent'?0:8;c.fillText(str,W/2,y,max);c.shadowBlur=0;
  }
  function wrap(c,text,maxWidth){
    const out=[];for(const paragraph of text.split('\n')){let line='';for(const ch of paragraph){if(line&&c.measureText(line+ch).width>maxWidth){out.push(line);line=ch}else line+=ch}out.push(line)}return out;
  }
  function header(c,p,theme,year){
    // A soft sky-only veil preserves the original scene and makes the title legible.
    const veil=c.createLinearGradient(0,0,0,430);
    veil.addColorStop(0,theme==='sunrise'?'rgba(23,25,55,.42)':'rgba(255,247,230,.39)');
    veil.addColorStop(.68,theme==='sunrise'?'rgba(23,25,55,.14)':'rgba(255,247,230,.12)');veil.addColorStop(1,theme==='sunrise'?'rgba(23,25,55,0)':'rgba(255,247,230,0)');
    c.fillStyle=veil;c.fillRect(0,0,W,430);
    text(c,String(year),73,46,p.secondary,{family:'Georgia,serif',shadow:p.shadow});
    text(c,'謹 賀 新 年',151,74,p.ink,{weight:'bold',shadow:p.shadow});
    text(c,'HAPPY NEW YEAR',220,25,p.secondary,{family:'Georgia,serif',weight:'bold',shadow:p.shadow});
  }
  function greeting(c,p,theme,sender,message,reveal){
    if(reveal<=0)return;
    c.save();c.globalAlpha=reveal;
    const raw=message.trim(), maxWidth=608;
    let lines=[],size=34;
    if(raw){for(size=34;size>=22;size-=2){c.font='bold '+size+'px '+sans;lines=wrap(c,raw,maxWidth);if(lines.length<=5&&lines.length*(size+10)+(sender?40:0)<=194)break}
      if(lines.length>5||size<22){size=22;c.font='bold 22px '+sans;lines=wrap(c,raw.replace(/\s+/g,' '),maxWidth)}
    }
    const step=size+10, total=lines.length*step+(sender?40:0);
    const y=347-total/2+step/2;
    // Keep all text in the sky/upper paper area, never over the mountain or the shrine.
    if(theme==='sunrise'){
      const bg=c.createLinearGradient(0,y-50,0,y+total+25);
      bg.addColorStop(0,'rgba(40,34,58,0)');bg.addColorStop(.25,'rgba(40,34,58,.32)');
      bg.addColorStop(.75,'rgba(40,34,58,.32)');bg.addColorStop(1,'rgba(40,34,58,0)');
      c.fillStyle=bg;c.fillRect(0,y-50,W,total+75);
    }
    lines.forEach((line,i)=>text(c,line,y+i*step,size,p.ink,{family:sans,weight:'bold',max:maxWidth,shadow:p.shadow}));
    if(sender)text(c,'From: '+sender,y+lines.length*step+12,27,p.secondary,{family:sans,max:620,shadow:p.shadow});
    c.restore();
  }
  function petals(c,t,reveal,theme){
    const a=.35+.45*reveal;
    sprite(c,'petals',theme==='washi'?390:610,theme==='washi'?1070:520+Math.sin(t*.5)*24,theme==='washi'?480:210,{alpha:a,angle:Math.sin(t*.4)*.13});
    sprite(c,'petals',theme==='washi'?115:112,theme==='washi'?570:475+Math.cos(t*.6)*15,170,{alpha:a*.62,angle:-.25+Math.sin(t*.45)*.14,flip:true});
  }
  function draw(c,{theme='sunrise',time=0,year=2027,sender='',message='',prompt=false}={}){
    if(!palettes[theme])theme='sunrise';
    const p=palettes[theme],t=Math.max(0,time),rise=smooth((t-.3)/4.8),entry=smooth((t-3.5)/3),reveal=smooth((t-6)/2);
    c.clearRect(0,0,W,H);
    c.fillStyle='#efe0ca';c.fillRect(0,0,W,H);
    if(images[theme])c.drawImage(images[theme],0,0,W,H);
    if(theme==='sunrise'){
      // Clip the animated sun at the actual Fuji ridge so it emerges from behind the mountain.
      c.save();c.beginPath();c.moveTo(0,0);c.lineTo(W,0);c.lineTo(W,795);c.lineTo(660,766);c.lineTo(570,748);c.lineTo(510,710);c.lineTo(450,673);c.lineTo(401,641);c.lineTo(355,646);c.lineTo(290,692);c.lineTo(200,747);c.lineTo(100,777);c.lineTo(0,804);c.closePath();c.clip();
      sprite(c,'sun',415,825-285*rise,310,{alpha:.9});c.restore();
      sprite(c,'plum',143,1081,270,{alpha:.9+.1*entry,angle:-.15});
      sprite(c,'sheep',565,1135-22*entry+Math.sin(t*2)*4*entry,280,{alpha:1});
    }else if(theme==='shrine'){
      sprite(c,'mizuhiki',660,548,120,{alpha:.25+.75*rise,angle:Math.sin(t)*.05});
      sprite(c,'kadomatsu',145,1128-25*entry,230,{alpha:1});
      sprite(c,'sheep',576,1180-25*entry+Math.sin(t*2)*4*entry,230,{alpha:1});
    }else{
      sprite(c,'plum',159,537,278,{alpha:.55+.45*rise,angle:-.13});
      sprite(c,'fan',407,697,440,{alpha:.35+.65*rise,angle:-.13*(1-rise)});
      sprite(c,'mizuhiki',627,547,130,{alpha:.45+.55*rise,angle:.08*Math.sin(t)});
      sprite(c,'mochi',208,1019-23*entry,248,{alpha:1});
      sprite(c,'sheep',505,1021-24*entry+Math.sin(t*2)*4*entry,292,{alpha:1});
    }
    petals(c,t,reveal,theme);
    header(c,p,theme,year);
    greeting(c,p,theme,sender,message,reveal);
    c.save();c.strokeStyle=theme==='sunrise'?'rgba(255,231,179,.75)':'rgba(161,108,54,.64)';c.lineWidth=2;c.strokeRect(20,20,W-40,H-40);c.restore();
    if(prompt){
      c.save();c.fillStyle='rgba(44,28,28,.78)';c.beginPath();c.roundRect(139,1257,478,53,26);c.fill();
      text(c,theme==='sunrise'?'タップして初日の出を迎える':'タップして新年のご挨拶',1283,24,'#fff7e8',{family:sans,weight:'bold'});c.restore();
    }
  }
  return {draw,load};
})();
