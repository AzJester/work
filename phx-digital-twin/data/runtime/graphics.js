// Three.js restores its own buffers. Keep the view visibly suspended until
// the existing animation loop presents a frame with current data again.
export function graphicsRecovery(canvas, onRestore) {
  let suspended = false, recovering = false, timer;
  const dialog = document.createElement('dialog');
  dialog.id = 'graphics-recovery';
  dialog.setAttribute('aria-labelledby','graphics-title');
  dialog.setAttribute('aria-describedby','graphics-state');
  dialog.innerHTML = `<style>
    #graphics-recovery{max-width:min(92vw,28rem);background:#10222c;color:#edf6fb;border:1px solid #647e8c;border-radius:12px;padding:1.25rem;margin:auto}
    #graphics-recovery::backdrop{background:#081014f0}
    #graphics-recovery p{line-height:1.5;margin:12px 0}
    #graphics-recovery button{min-height:44px;background:#ffbe58;border:0;color:#081014;padding:10px 16px;border-radius:8px;font:inherit;cursor:pointer}
    #graphics-recovery button+button{background:#203c49;color:white}
  </style><strong id="graphics-title">3D display suspended</strong>
  <p id="graphics-state" role="status"></p><button type="button">Open 2D plan</button>
  <button type="button">Retry 3D</button>`;
  document.body.append(dialog);
  const text = dialog.querySelector('p'), [plan,retry] = dialog.querySelectorAll('button');
  dialog.oncancel = event => event.preventDefault();
  plan.onclick = () => {
    const url = new URL(location.href);
    url.searchParams.set('plan','1');
    location.assign(url);
  };
  retry.onclick = () => location.reload();
  canvas.addEventListener('webglcontextlost',event => {
    event.preventDefault();
    if (suspended) return;
    suspended = true;
    recovering = false;
    canvas.dataset.rendered = 'false';
    document.querySelector('#replay')?.close();
    text.textContent = 'Graphics interrupted. The picture is out of date. Trying to restore the display…';
    if (!dialog.open) dialog.showModal();
    clearTimeout(timer);
    timer = setTimeout(() => {
      text.textContent = 'Graphics are still unavailable. Open the airport plan without traffic or reload to retry 3D.';
    },5000);
  });
  canvas.addEventListener('webglcontextrestored',() => {
    if (!suspended) return;
    suspended = false;
    recovering = true;
    text.textContent = 'Restoring the airport view…';
    onRestore();
  });
  return {
    get suspended() { return suspended; },
    presented() {
      if (suspended) return;
      if (canvas.dataset.rendered !== 'true') {
        canvas.dataset.rendered = 'true';
        document.querySelector('#loading').hidden = true;
      }
      if (!recovering) return;
      recovering = false;
      clearTimeout(timer);
      dialog.close();
      canvas.focus({preventScroll:true});
    },
  };
}
