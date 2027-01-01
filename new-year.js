(() => {
  const $=id=>document.getElementById(id);
  const canvas=$('cardCanvas'),ctx=canvas.getContext('2d');
  const sender=$('senderName'),message=$('cardMessage'),duration=$('duration');
  const menu=$('settings'),save=$('saveOptions'),toggle=document.querySelector('.kui-nav__toggle');
  const android=navigator.userAgentData?.platform==='Android'||/Android/i.test(navigator.userAgent);
  const androidHelp='保存先は Chrome の右上の「︙」から「ダウンロード」を開いて確認できます。';
  if(android)save.classList.add('android');
  let ready=false,theme='sunrise',start=null,recording=false,rec=null,stream=null,parts=[],finishRequested=false,lastFrame=-Infinity,idleStart=performance.now(),generation=0,resultURL=null;
  function settings(){return {theme,year:2027,sender:sender.value.trim(),message:message.value};}
  function status(text=''){$('status').textContent=text;$('status').hidden=!text;}
  function lock(value){
    document.querySelectorAll('.control-panel button,.control-panel input,.control-panel textarea,.control-panel select,#quickReset,#quickSave,.kui-nav__toggle').forEach(el=>el.disabled=value);
    $('recordingStatus').classList.toggle('active',recording);
  }
  function bindSheet(dialog,trigger,close){
    function set(open){
      if(open&&dialog.open)return;
      if(!open&&!dialog.open)return;
      document.body.dataset.navState=open?'expanded':'collapsed';
      trigger.setAttribute('aria-expanded',String(open));
      if(open){dialog.showModal();dialog.scrollTop=0;}
      else {dialog.close();if(!trigger.disabled)trigger.focus({preventScroll:true});}
    }
    close.onclick=()=>set(false);
    dialog.oncancel=e=>{e.preventDefault();set(false)};
    dialog.onclick=e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientY<r.top||e.clientX<r.left||e.clientX>r.right)set(false)};
    return set;
  }
  const setMenu=bindSheet(menu,toggle,$('closeMenu'));
  const setSave=bindSheet(save,$('quickSave'),$('closeSave'));
  toggle.onclick=()=>setMenu(true);
  function reset(){if(recording||!ready)return;start=null;idleStart=performance.now();status();}
  function play(){if(recording||!ready)return;start=performance.now();status();}
  function tick(now){
    const time=start===null?0:Math.max(0,(now-start)*12/(Number(duration.value)*1000));
    const frameTime=Math.min(12,time),prompt=start===null;
    const motionTime=Math.max(0,(now-(start??idleStart))/1000);
    const finishing=recording&&time>=12&&!finishRequested;
    if(finishing||now-lastFrame>=(recording||(!prompt&&time<12)?30:50)){
      NewYearArt.draw(ctx,{...settings(),time:frameTime,motionTime,prompt});
      lastFrame=now;
    }
    if(recording){$('recProgress').textContent=Math.min(100,Math.floor(time/12*100));if(time>=12&&!finishRequested&&rec?.state==='recording'){finishRequested=true;rec.stop()}}
    requestAnimationFrame(tick);
  }
  function release(){stream?.getTracks().forEach(track=>track.stop());stream=null;recording=false;rec=null;lock(false)}
  function clearResult(){
    generation++;
    if(resultURL){const old=resultURL;setTimeout(()=>URL.revokeObjectURL(old),60000);resultURL=null;}
    $('moviePreview').pause();$('moviePreview').removeAttribute('src');$('moviePreview').load();
    $('stillPreview').removeAttribute('src');
    for(const id of ['downloadMovie','saveStill'])$(id).removeAttribute('href');
    for(const id of ['stillPreview','shareStill','saveStill','shareMovie'])$(id).hidden=true;
    $('shareStill').onclick=$('shareMovie').onclick=null;
  }
  function switchPanel(video){
    $('saveTitle').textContent=video?'動画ができました':'カードを保存';
    $('moviePanel').hidden=!video;$('stillPanel').hidden=video;
  }
  function showResult(blob,filename,video=false){
    resultURL=URL.createObjectURL(blob);
    const file=new File([blob],filename,{type:blob.type});
    const preview=video?$('moviePreview'):$('stillPreview'),link=video?$('downloadMovie'):$('saveStill'),share=video?$('shareMovie'):$('shareStill'),hint=video?$('movieStatus'):$('imageStatus');
    preview.src=link.href=resultURL;preview.hidden=link.hidden=false;
    link.download=filename;link.textContent=video?'動画をダウンロード（'+filename.split('.').pop().toUpperCase()+'）':'画像をダウンロード（PNG）';
    hint.textContent=android?androidHelp:video?'動画をダウンロードして保存できます。':'画像を長押しして保存することもできます。';
    link.onclick=()=>{hint.textContent=android?androidHelp:'保存が始まらない場合は、共有または長押しをお試しください。'};
    try{if(navigator.share&&navigator.canShare?.({files:[file]})){
      share.hidden=false;share.onclick=async()=>{try{await navigator.share({files:[file]})}catch(e){if(e.name!=='AbortError')hint.textContent='共有できませんでした。ダウンロードをお試しください。'}};
    }}catch{}
    if(!save.open)setSave(true);
  }
  function exportVideo(){
    if(recording||!ready)return;
    setMenu(false);setSave(false);clearResult();
    try{
      if(!window.MediaRecorder||!canvas.captureStream)throw Error('unsupported');
      const mimeType=['video/mp4;codecs=avc1.42E028','video/mp4','video/webm;codecs=vp8','video/webm'].find(type=>MediaRecorder.isTypeSupported(type));
      if(!mimeType)throw Error('unsupported');
      stream=canvas.captureStream(30);rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:6000000});
      parts=[];finishRequested=false;let failed=false;
      rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
      rec.onerror=()=>{failed=true;release();status('動画の作成に失敗しました。PNG保存をお試しください。')};
      rec.onstop=()=>{release();if(failed||!parts.length){status('動画の作成に失敗しました。PNG保存をお試しください。');return}const type=mimeType.split(';')[0];switchPanel(true);showResult(new Blob(parts,{type}),'new_year_2027.'+(type.includes('mp4')?'mp4':'webm'),true)};
      start=performance.now();NewYearArt.draw(ctx,{...settings(),time:0});recording=true;lock(true);$('recProgress').textContent='0';status();rec.start();
    }catch(error){release();status('このブラウザでは動画を作成できません。PNG保存をお試しください。')}
  }
  function exportImage(){
    if(recording||!ready)return;
    setMenu(false);clearResult();switchPanel(false);setSave(true);
    const id=generation;
    $('saveMovie').textContent='動画を最初から保存（'+duration.value+'秒）';
    $('imageStatus').textContent='画像を準備中…';
    const final=document.createElement('canvas');final.width=canvas.width;final.height=canvas.height;
    NewYearArt.draw(final.getContext('2d'),{...settings(),time:12});
    try{final.toBlob(blob=>{if(id!==generation||!save.open)return;if(blob)showResult(blob,'new_year_2027.png');else $('imageStatus').textContent='画像の作成に失敗しました。再度お試しください。'},'image/png')}
    catch{$('imageStatus').textContent='画像の作成に失敗しました。再度お試しください。'}
  }
  document.querySelectorAll('[data-theme]').forEach(btn=>btn.addEventListener('click',()=>{theme=btn.dataset.theme;document.querySelectorAll('[data-theme]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));reset()}));
  canvas.addEventListener('pointerdown',play);canvas.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();play()}});
  $('preview').onclick=()=>{setMenu(false);play()};
  $('replayBtn').onclick=()=>{setMenu(false);reset()};$('quickReset').onclick=reset;duration.onchange=reset;
  $('recordBtn').onclick=$('saveMovie').onclick=exportVideo;
  $('captureBtn').onclick=$('quickSave').onclick=exportImage;
  save.addEventListener('close',()=>{if(!save.open&&!recording)clearResult()});
  lock(true);
  NewYearArt.load().then(()=>{ready=true;lock(false);reset();requestAnimationFrame(tick)}).catch(()=>status('素材を読み込めませんでした。ページを再読み込みしてください。'));
})();
