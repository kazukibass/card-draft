(() => {
  const $=id=>document.getElementById(id);
  const canvas=$('cardCanvas'),ctx=canvas.getContext('2d');
  const sender=$('senderName'),message=$('cardMessage'),duration=$('duration');
  let ready=false,theme='sunrise',start=null,recording=false,rec=null,stream=null,parts=[],resultURL=null,resultFile=null,finishRequested=false,lastFrame=-Infinity,lastKey='';
  function settings(){return {theme,year:2027,sender:sender.value.trim(),message:message.value};}
  function lock(value){document.querySelectorAll('.control-panel button,.control-panel input,.control-panel textarea,.control-panel select').forEach(el=>el.disabled=value);$('recordingStatus').classList.toggle('active',value)}
  function reset(){if(recording||!ready)return;start=null;$('status').textContent=theme==='sunrise'?'カードをタップすると初日の出が昇ります。':'カードをタップすると新年のご挨拶が始まります。';}
  function play(){if(recording||!ready)return;start=performance.now();$('status').textContent='プレビューを再生中';}
  function tick(now){
    const time=start===null?0:Math.max(0,(now-start)*12/(Number(duration.value)*1000));
    const state=settings(),frameTime=Math.min(12,time),prompt=start===null;
    const key=JSON.stringify([state,frameTime,prompt]);
    if(key!==lastKey&&(now-lastFrame>=30||frameTime===12)){
      NewYearArt.draw(ctx,{...state,time:frameTime,prompt});
      lastFrame=now;lastKey=key;
    }
    if(recording){$('recProgress').textContent=Math.min(100,Math.floor(time/12*100));if(time>=12&&!finishRequested&&rec?.state==='recording'){finishRequested=true;rec.stop()}}
    else if(time>=12&&$('status').textContent==='プレビューを再生中')$('status').textContent='プレビュー完了。動画や画像を保存できます。';
    requestAnimationFrame(tick);
  }
  function release(){stream?.getTracks().forEach(track=>track.stop());stream=null;recording=false;rec=null;lock(false)}
  function showResult(blob,filename,video=false){
    if(resultURL)URL.revokeObjectURL(resultURL);
    resultURL=URL.createObjectURL(blob);
    resultFile=new File([blob],filename,{type:blob.type});
    $('savedVideo').pause();$('savedVideo').hidden=!video;
    if(video)$('savedVideo').src=resultURL;else $('savedVideo').removeAttribute('src');
    const link=$('downloadLink');link.href=resultURL;link.download=filename;link.textContent=video?'動画をダウンロード':'画像をダウンロード';
    const canShare=Boolean(navigator.share&&navigator.canShare&&navigator.canShare({files:[resultFile]}));
    $('shareBtn').hidden=!canShare;$('saveResult').hidden=false;$('status').textContent='作成できました。ダウンロードまたは共有で保存してください。';
    $('saveResult').scrollIntoView({block:'nearest',behavior:'smooth'});
  }
  function exportVideo(){
    if(recording||!ready)return;
    try{
      if(!window.MediaRecorder||!canvas.captureStream)throw Error('unsupported');
      const mimeType=['video/mp4;codecs=avc1.42E028','video/mp4','video/webm;codecs=vp8','video/webm'].find(type=>MediaRecorder.isTypeSupported(type));
      if(!mimeType)throw Error('unsupported');
      stream=canvas.captureStream(30);rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:6000000});
      parts=[];finishRequested=false;let failed=false;
      rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
      rec.onerror=()=>{failed=true;release();$('status').textContent='動画の作成に失敗しました。PNG保存をお試しください。'};
      rec.onstop=()=>{release();if(failed||!parts.length){$('status').textContent='動画の作成に失敗しました。PNG保存をお試しください。';return}const type=mimeType.split(';')[0];showResult(new Blob(parts,{type}),'new_year_2027.'+(type.includes('mp4')?'mp4':'webm'),true)};
      start=performance.now();NewYearArt.draw(ctx,{...settings(),time:0});recording=true;lock(true);$('recProgress').textContent='0';$('status').textContent='動画を作成しています。この画面を開いたままお待ちください。';rec.start();
    }catch(error){release();$('status').textContent='このブラウザでは動画を作成できません。PNG保存をお試しください。'}
  }
  function exportImage(){
    if(recording||!ready)return;
    const final=document.createElement('canvas');final.width=canvas.width;final.height=canvas.height;
    NewYearArt.draw(final.getContext('2d'),{...settings(),time:12});
    final.toBlob(blob=>{if(blob)showResult(blob,'new_year_2027.png');else $('status').textContent='画像の作成に失敗しました。再度お試しください。'},'image/png');
  }
  document.querySelectorAll('[data-theme]').forEach(btn=>btn.addEventListener('click',()=>{theme=btn.dataset.theme;document.querySelectorAll('[data-theme]').forEach(b=>{b.classList.toggle('active',b===btn);b.setAttribute('aria-pressed',String(b===btn))});reset()}));
  canvas.addEventListener('pointerdown',play);canvas.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();play()}});
  $('preview').onclick=()=>{play();canvas.scrollIntoView({block:'center',behavior:'smooth'})};
  $('replayBtn').onclick=reset;duration.onchange=reset;
  $('recordBtn').onclick=exportVideo;$('captureBtn').onclick=exportImage;
  $('shareBtn').onclick=async()=>{try{await navigator.share({files:[resultFile]})}catch(e){if(e.name!=='AbortError')$('status').textContent='共有できませんでした。ダウンロードをお試しください。'}};
  document.querySelectorAll('.control-panel button,.control-panel input,.control-panel textarea,.control-panel select').forEach(el=>el.disabled=true);
  NewYearArt.load().then(()=>{ready=true;lock(false);reset();requestAnimationFrame(tick)}).catch(()=>{$('status').textContent='素材を読み込めませんでした。ページを再読み込みしてください。';});
})();
